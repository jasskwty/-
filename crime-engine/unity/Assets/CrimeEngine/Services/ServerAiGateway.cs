using System.Threading;
using System.Threading.Tasks;
using CrimeEngine.Core.Ai;

namespace CrimeEngine.Services
{
    /// <summary>Carries the requests of the AI director to the server.</summary>
    public sealed class ServerAiGateway : IAiGateway
    {
        private const int StoryTimeout = 130;
        private const int LiveTimeout = 20;

        private readonly GameServer _server;

        public ServerAiGateway(GameServer server)
        {
            _server = server;
        }

        public bool IsAvailable => _server.IsOnline;

        public Task<string> RequestAsync(string operation, string requestJson, CancellationToken token)
        {
            bool isStory = operation == AiOperations.Narrative || operation == AiOperations.Concept;
            return _server.PostAsync("/v1/ai/" + operation, requestJson, isStory ? StoryTimeout : LiveTimeout, token);
        }
    }
}
