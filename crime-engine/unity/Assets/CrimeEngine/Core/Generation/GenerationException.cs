using System;

namespace CrimeEngine.Core.Generation
{
    /// <summary>A draft could not be completed. The generator answers with a new draft from the next sub-seed.</summary>
    internal sealed class GenerationException : Exception
    {
        public GenerationException(string message)
            : base(message)
        {
        }
    }
}
