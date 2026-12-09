---
title: TPU kernel optimization for sequence models
date: 2026-10-13
description: Re-implementing CUDA kernels for structured state space models from
  scratch on TPU
type: blog
tags:
  - ml-systems
featuredImage: mamba_tpu_roofiline_plot.png
---
# Motivation

The transformer has become the de-facto building block of foundation models, where an ugly tradeoff emerges. At inference time, transformers crucially trade off **accuracy for latency**. The KV cache used for generating tokens grows linearly with sequence length, and memory bandwidth becomes a bottleneck and impediment to fast inference. A tradeoff exists because one could choose to drop entries from the KV cache, which would reduce bandwidth usage, but would also likely lead to accuracy degradation.

One night, when I was debugging a memory allocation bug in vLLM affecting the Qwen family of open-weight models, I was surprised to find out that some blocks in these models use *constant* space for their inference state. Clearly, the open-source community was surprised too: vLLM at the time did not have a way to allocate physical memory for these special blocks independently of traditional attention-based blocks - the assumption that inference state grew linearly with sequence length was still very much ingrained within the system. 

Can we build an accurate model entirely out of these memory-efficient building blocks, side-stepping the accuracy vs. latency tradeoff that comes with transformers? For now, that seems unlikely, but these blocks, known in the literature as **mamba** blocks, are here to stay. However, the rich toolkit developed for transformer inference optimization - KV cache compression, flash attention, and more - will not be readily applicable here. So how can we perform efficient inference with these transformer alternatives?

## What makes mamba's architecture different from the transformer?

The selective state update found in Mamba is a recurrence that uses the previous hidden state $h_{t - 1}$ to compute the current hidden state $h_{t}$. Because of this dependency, there is no easy way to vectorize sequence encoding like we can when working with transformers. While it might seem that the only way to compute the recurrence is to go step by step, there is a better way. When adding up the numbers 1 to 100, we don't need to go left-to-right: we can split up the sum any way we want to divide and conquer. Associativity invites the use of the decades old **parallel prefix** algorithm to compute large sums and mamba's recurrent state updates alike, in parallel.

![While it might not be obvious at first, the state updates in mamba can be parallelized.](/assets/mamba_ssm_forward.drawio.svg)

## TPU v5e roofline model

If you want to throw a mamba-based model at your ML problem of choice, you will probably be fine renting a GPU and running the official source code. But where's the fun in that? Different accelerators like TPU and Trainium offer the chance to achieve **better performance** at lower cost or energy utilization. For this experiment, I am writing kernels to run mamba efficiently on TPU.

Before trying to port CUDA kernels to JAX though, I wanted to see how much performance I could get out of a simple for loop that computes mamba's state updates sequentially.

![You can land on *very* different parts of the roofline based on how you write your loop.](./mamba_tpu_roofiline_plot.png)

My first instinct was to initialize a mamba block and a batch of 32 sequences, with length 128, which should saturate matrix multiplication on TPU v5e's 128x128 systolic arrays. For me, the quickest way to bring up mamba on TPU was to remove the CUDA kernels, and instead just write a for loop that called the model's forward pass 128 times in a row, while maintaining the hidden state in a python dictionary outside of the for loop.

This proved to be quite costly, as the loop read the hidden state on each iteration, firing off a large number of device-memory transfers. Approach #1 left the device idle 99% of the time (embarrassing), so I didn't include it in the roofline model above.

On the second try, I moved the for-loop to inside the `forward()` method of the original `torch.nn` module for a mamba block. My reasoning was that moving the loop inside the forward pass would avoid the unnecessary reads of hidden state from before, and that TorchInductor (PyTorch's compiler) would find the loop in the forward pass and magically apply its own optimizations. This approach certainly performed a lot better, denoted as attempt-1 in the roofline model above.

Until now, all performance gains have come from following best practices that can be found in the TorchTPU docs (e.g., reduce python logic in loops wherever possible). Things got interesting when I discovered the impact of data layout on the efficiency of my code, even for the small mamba block I was experimenting with.

## References

[1] A. Gu and T. Dao, “Mamba: Linear-Time Sequence Modeling With Selective State Spaces,” arXiv.org, Dec. 01, 2023. https://arxiv.org/abs/2312.00752 (accessed Oct. 22, 2026).
