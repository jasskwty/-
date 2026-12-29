using System;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Networking;

namespace CrimeEngine.Services
{
    /// <summary>
    /// Talks to the small server that holds the API keys. After repeated failures it stops trying for a while, so a
    /// lost connection never slows the game down.
    /// </summary>
    public sealed class GameServer
    {
        private const int FailuresBeforePause = 3;
        private const float PauseSeconds = 60f;

        private readonly GameSettings _settings;
        private bool _answered;
        private bool _hasVoice;
        private int _failures;
        private float _pausedUntil;

        public GameServer(GameSettings settings)
        {
            _settings = settings;
        }

        public bool IsOnline => _settings.UseServer && _answered && Time.realtimeSinceStartup >= _pausedUntil;

        public bool HasVoice => IsOnline && _hasVoice;

        /// <summary>Asks the server whether it is there. Never throws.</summary>
        public async Task<bool> CheckAsync(CancellationToken token)
        {
            _answered = false;
            if (!_settings.UseServer || !TryBuildUrl("/health", out string url))
            {
                return false;
            }

            using (UnityWebRequest request = UnityWebRequest.Get(url))
            {
                request.timeout = 4;
                try
                {
                    await SendAsync(request, token);
                    JObject health = JObject.Parse(request.downloadHandler.text);
                    _hasVoice = (bool?)health["voice"] == true;
                    _answered = true;
                    _failures = 0;
                    _pausedUntil = 0f;
                }
                catch (Exception exception) when (exception is ServerException || exception is OperationCanceledException || exception is Newtonsoft.Json.JsonException)
                {
                    Debug.Log("The Crime Engine server is not available: " + exception.Message);
                }
            }

            return _answered;
        }

        /// <summary>Posts a JSON object and returns the JSON answer.</summary>
        /// <exception cref="ServerException">The server is unreachable or refused.</exception>
        public async Task<string> PostAsync(string path, string json, int timeoutSeconds, CancellationToken token)
        {
            if (!TryBuildUrl(path, out string url))
            {
                throw new ServerException("The server address is not usable: " + _settings.ServerUrl);
            }

            using (var request = new UnityWebRequest(url, UnityWebRequest.kHttpVerbPOST))
            {
                request.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(json)) { contentType = "application/json" };
                request.downloadHandler = new DownloadHandlerBuffer();
                request.timeout = timeoutSeconds;
                if (!string.IsNullOrEmpty(_settings.ServerToken))
                {
                    request.SetRequestHeader("Authorization", "Bearer " + _settings.ServerToken);
                }

                try
                {
                    await SendAsync(request, token);
                    _failures = 0;
                    return request.downloadHandler.text;
                }
                catch (ServerException)
                {
                    if (++_failures >= FailuresBeforePause)
                    {
                        _failures = 0;
                        _pausedUntil = Time.realtimeSinceStartup + PauseSeconds;
                    }

                    throw;
                }
            }
        }

        private static async Task SendAsync(UnityWebRequest request, CancellationToken token)
        {
            token.ThrowIfCancellationRequested();
            using (token.Register(request.Abort))
            {
                await request.SendWebRequest();
            }

            token.ThrowIfCancellationRequested();
            if (request.result != UnityWebRequest.Result.Success)
            {
                throw new ServerException(request.responseCode + " " + request.error);
            }
        }

        /// <summary>Plain HTTP is only accepted on this computer, so a token never crosses a network unprotected.</summary>
        private bool TryBuildUrl(string path, out string url)
        {
            url = null;
            if (!Uri.TryCreate(_settings.ServerUrl, UriKind.Absolute, out Uri address))
            {
                return false;
            }

            if (address.Scheme != Uri.UriSchemeHttps && !(address.Scheme == Uri.UriSchemeHttp && address.IsLoopback))
            {
                return false;
            }

            url = address.GetLeftPart(UriPartial.Authority) + address.AbsolutePath.TrimEnd('/') + path;
            return true;
        }
    }

    /// <summary>The server is unreachable or refused a request.</summary>
    public sealed class ServerException : Exception
    {
        public ServerException(string message)
            : base(message)
        {
        }
    }
}
