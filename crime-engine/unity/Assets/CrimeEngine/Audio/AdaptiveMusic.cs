using System;
using CrimeEngine.Services;
using UnityEngine;

namespace CrimeEngine.Audio
{
    /// <summary>What the score should tell the player.</summary>
    public enum MusicMood
    {
        Silence,
        Menu,

        /// <summary>Walking through a place.</summary>
        Search,

        /// <summary>Reading, comparing, pinning things to the board.</summary>
        Analysis,

        /// <summary>Sitting across from somebody.</summary>
        Interview,

        /// <summary>The accusation and the verdict.</summary>
        Resolution
    }

    /// <summary>
    /// Plays all layers of the score in step and mixes them live. The mood chooses the layers, the tension decides how far
    /// the threatening ones come forward.
    /// </summary>
    public sealed class AdaptiveMusic : MonoBehaviour
    {
        private const float FadeSpeed = 0.45f;
        private const double StartDelay = 0.2;

        private static readonly int StemCount = Enum.GetValues(typeof(MusicStem)).Length;

        [SerializeField] private AudioLibrary library;

        private readonly float[] _target = new float[StemCount];
        private AudioSource[] _sources;
        private GameSettings _settings;
        private float _surge;

        public MusicMood Mood { get; set; } = MusicMood.Silence;

        /// <summary>0 to 1.</summary>
        public float Tension { get; set; }

        public void Initialize(GameSettings settings)
        {
            _settings = settings;
            _sources = new AudioSource[StemCount];
            double start = AudioSettings.dspTime + StartDelay;
            for (int i = 0; i < StemCount; i++)
            {
                AudioSource source = gameObject.AddComponent<AudioSource>();
                source.playOnAwake = false;
                source.loop = true;
                source.spatialBlend = 0f;
                source.priority = 0;
                source.volume = 0f;
                source.ignoreListenerPause = true;
                source.bypassListenerEffects = true;
                source.clip = library.Find((MusicStem)i);
                if (source.clip != null)
                {
                    source.PlayScheduled(start);
                }

                _sources[i] = source;
            }
        }

        /// <summary>Brings the threatening layers forward for a moment, for a clue or a contradiction.</summary>
        public void Surge(float strength)
        {
            _surge = Mathf.Max(_surge, strength);
        }

        private void Update()
        {
            if (_sources == null)
            {
                return;
            }

            float delta = Time.unscaledDeltaTime;
            _surge = Mathf.MoveTowards(_surge, 0f, delta / 7f);
            Mix(Mood, Mathf.Clamp01(Tension + _surge), _target);
            for (int i = 0; i < StemCount; i++)
            {
                float volume = _target[i] * _settings.MusicVolume;
                _sources[i].volume = Mathf.MoveTowards(_sources[i].volume, volume, delta * FadeSpeed * Mathf.Max(0.15f, volume));
            }
        }

        private static void Mix(MusicMood mood, float tension, float[] stems)
        {
            Array.Clear(stems, 0, stems.Length);
            switch (mood)
            {
                case MusicMood.Menu:
                    Set(stems, pad: 0.7f, piano: 0.6f, bass: 0.2f);
                    break;
                case MusicMood.Search:
                    Set(stems, pad: 0.5f, piano: 0.12f, bass: 0.35f * tension, pulse: Late(tension, 0.35f) * 0.6f, strings: Late(tension, 0.55f) * 0.5f);
                    break;
                case MusicMood.Analysis:
                    Set(stems, pad: 0.45f, piano: 0.55f, bass: 0.25f, pulse: Late(tension, 0.6f) * 0.4f);
                    break;
                case MusicMood.Interview:
                    Set(stems, pad: 0.35f, piano: 0.18f * (1f - tension), bass: 0.3f + 0.4f * tension, pulse: Late(tension, 0.25f) * 0.8f,
                        strings: Late(tension, 0.45f) * 0.85f, drums: Late(tension, 0.72f) * 0.8f);
                    break;
                case MusicMood.Resolution:
                    Set(stems, pad: 0.7f, piano: 0.4f, bass: 0.4f, strings: 0.6f, choir: 0.55f);
                    break;
            }
        }

        private static void Set(
            float[] stems, float pad = 0f, float piano = 0f, float bass = 0f, float pulse = 0f, float strings = 0f, float drums = 0f, float choir = 0f)
        {
            stems[(int)MusicStem.Pad] = pad;
            stems[(int)MusicStem.Piano] = piano;
            stems[(int)MusicStem.Bass] = bass;
            stems[(int)MusicStem.Pulse] = pulse;
            stems[(int)MusicStem.Strings] = strings;
            stems[(int)MusicStem.Drums] = drums;
            stems[(int)MusicStem.Choir] = choir;
        }

        /// <summary>Zero until the tension passes the threshold, then rising to one.</summary>
        private static float Late(float tension, float threshold)
        {
            return Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(threshold, Mathf.Min(1f, threshold + 0.35f), tension));
        }
    }
}
