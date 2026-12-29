using CrimeEngine.Core.Staging;
using CrimeEngine.Services;
using UnityEngine;

namespace CrimeEngine.Characters
{
    /// <summary>Speaks one line at a time, with a voice when there is one and with moving lips in any case.</summary>
    public sealed class SpeechPlayer
    {
        private readonly AudioSource _source;
        private float _silentTime;
        private bool _hasVoice;

        public SpeechPlayer(AudioSource source)
        {
            _source = source;
            _source.playOnAwake = false;
            _source.loop = false;
        }

        public SpeechTrack Track { get; private set; }

        public bool IsSpeaking { get; private set; }

        /// <summary>Position in <see cref="Track"/> in seconds.</summary>
        public float Position => _hasVoice ? _source.time : _silentTime;

        /// <summary>0 to 1. Subtitles follow it.</summary>
        public float Progress => !IsSpeaking || Track.Duration <= 0f ? 1f : Mathf.Clamp01(Position / Track.Duration);

        /// <param name="text">The line.</param>
        /// <param name="line">Its recording, or null.</param>
        /// <param name="rate">Speaking rate when there is no recording.</param>
        /// <param name="volume">0 to 1.</param>
        public void Begin(string text, SpokenLine line, float rate, float volume)
        {
            Stop();
            _hasVoice = line?.Clip != null;
            Track = _hasVoice && line.Characters.Length > 0
                ? SpeechTrack.FromTiming(line.Characters, line.Starts, line.Ends)
                : SpeechTrack.FromText(text, rate);
            _silentTime = 0f;
            IsSpeaking = true;
            if (_hasVoice)
            {
                _source.clip = line.Clip;
                _source.pitch = line.Pitch;
                _source.volume = volume;
                _source.Play();
            }
        }

        public void Stop()
        {
            if (_hasVoice)
            {
                _source.Stop();
            }

            IsSpeaking = false;
        }

        public void Tick(float deltaTime)
        {
            if (!IsSpeaking)
            {
                return;
            }

            _silentTime += deltaTime;
            IsSpeaking = _hasVoice ? _source.isPlaying : _silentTime < Track.Duration;
        }
    }
}
