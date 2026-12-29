using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace CrimeEngine.Services
{
    /// <summary>One spoken line and the moment each letter is heard. The clip is null when there is no voice.</summary>
    public sealed class SpokenLine
    {
        public AudioClip Clip { get; set; }

        /// <summary>Playback speed of the clip. Times below are in clip seconds.</summary>
        public float Pitch { get; set; } = 1f;

        public string[] Characters { get; set; } = Array.Empty<string>();

        public float[] Starts { get; set; } = Array.Empty<float>();

        public float[] Ends { get; set; } = Array.Empty<float>();
    }

    /// <summary>Gives the characters their voices.</summary>
    public sealed class VoiceClient
    {
        private const int TimeoutSeconds = 30;
        private const int RememberedLines = 24;

        private readonly GameServer _server;
        private readonly Dictionary<string, SpokenLine> _spoken = new Dictionary<string, SpokenLine>();
        private readonly Queue<string> _order = new Queue<string>();

        public VoiceClient(GameServer server)
        {
            _server = server;
        }

        /// <summary>Returns null when no voice is available. The game then shows subtitles alone.</summary>
        public async Task<SpokenLine> SpeakAsync(PersonView person, string text, VoiceTone tone, CancellationToken token)
        {
            if (!_server.HasVoice || string.IsNullOrWhiteSpace(text))
            {
                return null;
            }

            string key = person.Id + "|" + tone + "|" + text;
            if (_spoken.TryGetValue(key, out SpokenLine known) && known.Clip != null)
            {
                return known;
            }

            float pitch = Mathf.Clamp(person.Voice.Pitch, 0.85f, 1.15f);
            var request = new JObject
            {
                ["text"] = text,
                ["gender"] = person.Gender.ToString(),
                ["voice"] = person.Voice.VoiceIndex,
                ["tone"] = tone.ToString(),
                // Pitch is applied while playing and changes the speed too, so the difference is taken out here.
                ["rate"] = Mathf.Clamp(person.Voice.Rate / pitch, 0.7f, 1.3f)
            };
            try
            {
                string answer = await _server.PostAsync("/v1/voice", request.ToString(Formatting.None), TimeoutSeconds, token);
                SpokenLine line = Read(JObject.Parse(answer), person.Name);
                line.Pitch = pitch;
                Remember(key, line);
                return line;
            }
            catch (Exception exception) when (exception is ServerException || exception is JsonException || exception is FormatException)
            {
                Debug.LogWarning("No voice for this line: " + exception.Message);
                return null;
            }
        }

        /// <summary>Frees every clip. Call it when a case ends.</summary>
        public void Forget()
        {
            foreach (SpokenLine line in _spoken.Values)
            {
                UnityEngine.Object.Destroy(line.Clip);
            }

            _spoken.Clear();
            _order.Clear();
        }

        private void Remember(string key, SpokenLine line)
        {
            _spoken[key] = line;
            _order.Enqueue(key);
            if (_order.Count > RememberedLines && _spoken.Remove(_order.Peek(), out SpokenLine old))
            {
                _order.Dequeue();
                UnityEngine.Object.Destroy(old.Clip);
            }
        }

        private static SpokenLine Read(JObject answer, string name)
        {
            byte[] bytes = Convert.FromBase64String((string)answer["audio"] ?? string.Empty);
            var samples = new float[bytes.Length / 2];
            for (int i = 0; i < samples.Length; i++)
            {
                samples[i] = (short)(bytes[2 * i] | (bytes[2 * i + 1] << 8)) / 32768f;
            }

            if (samples.Length == 0)
            {
                throw new FormatException("The answer has no sound.");
            }

            AudioClip clip = AudioClip.Create(name, samples.Length, 1, (int)answer["sampleRate"], false);
            clip.SetData(samples, 0);
            return new SpokenLine
            {
                Clip = clip,
                Characters = answer["characters"].ToObject<string[]>(),
                Starts = answer["starts"].ToObject<float[]>(),
                Ends = answer["ends"].ToObject<float[]>()
            };
        }
    }
}
