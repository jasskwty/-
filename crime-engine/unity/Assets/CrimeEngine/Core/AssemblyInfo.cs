using System.Runtime.CompilerServices;

// The ground truth types are internal on purpose: presentation code cannot name them, so it cannot leak them.
[assembly: InternalsVisibleTo("CrimeEngine.Core.Tests")]
