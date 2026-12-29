using System;
using UnityEngine;

namespace CrimeEngine.Audio
{
    /// <summary>
    /// The clock on the wall of the interrogation room. It ticks once a second and runs faster as the pressure grows.
    /// Close to breaking point the heartbeat of the suspect joins it.
    /// </summary>
    public sealed class TensionPulse : MonoBehaviour
    {
        private const float FastestTick = 0.42f;
        private const float HeartThreshold = 0.62f;

        [SerializeField, Tooltip("Where the clock hangs. Empty uses this object.")] private Transform clock;

        private SoundPlayer _player;
        private float _nextTick;
        private float _nextBeat;

        /// <summary>The clock can be heard ticking now.</summary>
        public event Action Ticked;

        /// <summary>0 to 1.</summary>
        public float Tension { get; set; }

        public bool IsRunning { get; set; }

        public void Initialize(SoundPlayer player)
        {
            _player = player;
        }

        public void PlaceClock(Transform place)
        {
            clock = place;
        }

        private void Update()
        {
            if (!IsRunning || _player == null)
            {
                return;
            }

            float now = Time.time;
            if (now >= _nextTick)
            {
                _nextTick = now + Mathf.Lerp(1f, FastestTick, Mathf.InverseLerp(0.2f, 1f, Tension));
                _player.PlayAt(SoundId.ClockTick, clock != null ? clock.position : transform.position, Mathf.Lerp(0.35f, 0.8f, Tension), 0.02f);
                Ticked?.Invoke();
            }

            if (Tension > HeartThreshold && now >= _nextBeat)
            {
                float strength = Mathf.InverseLerp(HeartThreshold, 1f, Tension);
                _nextBeat = now + 60f / Mathf.Lerp(74f, 128f, strength);
                _player.Play(SoundId.HeartBeat, 0.25f + 0.45f * strength);
            }
        }
    }
}
