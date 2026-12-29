using NUnit.Framework;

// The core keeps no shared mutable state, so its tests can run side by side.
[assembly: Parallelizable(ParallelScope.All)]
