using System.Threading;
using System.Threading.Tasks;

namespace CrimeEngine.Core.Ai
{
    /// <summary>
    /// The only door to the language model. It carries JSON both ways and knows nothing about cases, so the client can
    /// use HTTP, a local model or a recording in tests.
    /// </summary>
    public interface IAiGateway
    {
        /// <summary>False when no server is configured or the last calls failed. The game then writes its own lines.</summary>
        bool IsAvailable { get; }

        /// <param name="operation">One of <see cref="AiOperations"/>.</param>
        /// <param name="requestJson">A JSON object.</param>
        /// <param name="token">Cancels the call.</param>
        /// <returns>A JSON object. Failures are thrown.</returns>
        Task<string> RequestAsync(string operation, string requestJson, CancellationToken token);
    }

    public static class AiOperations
    {
        public const string Concept = "concept";
        public const string Narrative = "narrative";
        public const string Dialogue = "dialogue";
        public const string Intent = "intent";
        public const string Review = "review";
    }
}
