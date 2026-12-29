using UnityEngine;

namespace CrimeEngine.Audio
{
    /// <summary>
    /// A steady sound with a place in the room: rain on a window, a neon tube, a refrigerator. Walls and closed doors
    /// between it and the listener take away the high frequencies.
    /// </summary>
    [RequireComponent(typeof(AudioSource))]
    [RequireComponent(typeof(AudioLowPassFilter))]
    public sealed class LoopEmitter : MonoBehaviour
    {
        private const float OpenCutoff = 22000f;
        private const float BlockedCutoff = 900f;
        private const float BlockedVolume = 0.45f;
        private const float CheckInterval = 0.2f;

        /// <summary>Walls and furniture are on the default layer. The listener stands inside the body of the detective, which is not.</summary>
        private const int WallMask = 1 << 0;

        [SerializeField] private LoopId loop;
        [SerializeField, Range(0f, 1f)] private float volume = 0.6f;
        [SerializeField] private float nearDistance = 1.5f;
        [SerializeField] private float farDistance = 16f;
        [SerializeField, Tooltip("Heard everywhere in the place, without a direction.")] private bool isRoomTone;

        private AudioSource _source;
        private AudioLowPassFilter _filter;
        private SoundPlayer _player;
        private Transform _listener;
        private float _blocked;
        private float _nextCheck;
        private bool _isBlocked;

        public LoopId Loop => loop;

        /// <summary>Extra factor, for example the brightness of the lamp that hums.</summary>
        public float Level { get; set; } = 1f;

        /// <summary>Configures an emitter that was added by code.</summary>
        public void Configure(LoopId id, float loudness, float near, float far, bool everywhere)
        {
            loop = id;
            volume = loudness;
            nearDistance = near;
            farDistance = far;
            isRoomTone = everywhere;
        }

        public void Begin(SoundPlayer player, Transform listener)
        {
            _player = player;
            _listener = listener;
            _source = GetComponent<AudioSource>();
            _filter = GetComponent<AudioLowPassFilter>();
            AudioClip clip = player.Library.Find(loop);
            if (clip == null)
            {
                enabled = false;
                return;
            }

            SoundPlayer.MakeSpatial(_source, nearDistance, farDistance);
            _source.spatialBlend = isRoomTone ? 0f : 1f;
            _source.loop = true;
            _source.clip = clip;
            _source.volume = 0f;
            _source.time = Random.Range(0f, clip.length * 0.9f);
            _source.Play();
        }

        private void Update()
        {
            if (_player == null)
            {
                return;
            }

            if (!isRoomTone && Time.time >= _nextCheck)
            {
                _nextCheck = Time.time + CheckInterval;
                _isBlocked = Physics.Linecast(transform.position, _listener.position, WallMask, QueryTriggerInteraction.Ignore);
            }

            _blocked = Mathf.MoveTowards(_blocked, _isBlocked ? 1f : 0f, Time.deltaTime * 3f);
            _filter.cutoffFrequency = Mathf.Lerp(OpenCutoff, BlockedCutoff, _blocked);
            _source.volume = volume * Level * Mathf.Lerp(1f, BlockedVolume, _blocked) * _player.EffectsVolume;
        }
    }
}
