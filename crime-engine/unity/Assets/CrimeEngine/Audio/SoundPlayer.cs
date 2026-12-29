using System.Collections.Generic;
using CrimeEngine.Services;
using UnityEngine;

namespace CrimeEngine.Audio
{
    /// <summary>Plays short sounds, in space or on the interface, from a small pool of sources.</summary>
    public sealed class SoundPlayer : MonoBehaviour
    {
        private const int PoolSize = 20;

        [SerializeField] private AudioLibrary library;

        private readonly List<AudioSource> _pool = new List<AudioSource>();
        private AudioSource _interface;
        private GameSettings _settings;
        private int _next;

        public AudioLibrary Library => library;

        public float EffectsVolume => _settings.EffectsVolume;

        public void Initialize(GameSettings settings)
        {
            _settings = settings;
            for (int i = 0; i < PoolSize; i++)
            {
                var child = new GameObject("Voice " + i);
                child.transform.SetParent(transform, false);
                AudioSource source = child.AddComponent<AudioSource>();
                MakeSpatial(source, 1.2f, 22f);
                _pool.Add(source);
            }

            _interface = gameObject.AddComponent<AudioSource>();
            _interface.playOnAwake = false;
            _interface.spatialBlend = 0f;
            _interface.ignoreListenerPause = true;
            _interface.bypassListenerEffects = true;
            _settings.Changed += ApplySettings;
            ApplySettings();
        }

        /// <summary>Sets up a source that is heard from a place in the room.</summary>
        public static void MakeSpatial(AudioSource source, float nearDistance, float farDistance)
        {
            source.playOnAwake = false;
            source.spatialBlend = 1f;
            source.dopplerLevel = 0f;
            source.rolloffMode = AudioRolloffMode.Logarithmic;
            source.minDistance = nearDistance;
            source.maxDistance = farDistance;
            source.spread = 25f;
        }

        /// <summary>Plays without a place, for the interface.</summary>
        public void Play(SoundId id, float volume = 1f)
        {
            AudioClip clip = library.Pick(id);
            if (clip != null)
            {
                _interface.PlayOneShot(clip, volume * _settings.EffectsVolume);
            }
        }

        /// <summary>Plays at a place in the room.</summary>
        public void PlayAt(SoundId id, Vector3 position, float volume = 1f, float pitchVariation = 0.05f)
        {
            AudioClip clip = library.Pick(id);
            if (clip == null)
            {
                return;
            }

            AudioSource source = _pool[_next];
            _next = (_next + 1) % _pool.Count;
            source.transform.position = position;
            source.clip = clip;
            source.volume = volume * _settings.EffectsVolume;
            source.pitch = 1f + Random.Range(-pitchVariation, pitchVariation);
            source.Play();
        }

        private void ApplySettings()
        {
            AudioListener.volume = _settings.MasterVolume;
        }

        private void OnDestroy()
        {
            if (_settings != null)
            {
                _settings.Changed -= ApplySettings;
            }
        }
    }
}
