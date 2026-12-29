using CrimeEngine.Core.Common;
using CrimeEngine.Core.Investigation;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// Lets case time run while the detective is in the field, and turns every jump of the clock into a visible one: the
    /// hands and the daylight roll forward to the new hour.
    /// </summary>
    public sealed class TimeFlow : MonoBehaviour
    {
        private const float RealSecondsPerMinute = 5f;
        private const float LongestRoll = 3.2f;

        private InvestigationSession _session;
        private float _shown;
        private float _speed;
        private float _elapsed;

        /// <summary>Time runs only while this is set.</summary>
        public bool IsRunning { get; set; }

        /// <summary>The clock is catching up with a jump.</summary>
        public bool IsRolling { get; private set; }

        /// <summary>What clocks and windows show.</summary>
        public GameTime Shown => new GameTime(Mathf.FloorToInt(_shown));

        /// <summary>0 to 24, continuous.</summary>
        public float ShownHour => Mathf.Repeat(_shown, GameTime.MinutesPerDay) / 60f;

        public void Attach(InvestigationSession session)
        {
            _session = session;
            _shown = session?.Clock.Now.Minutes ?? 0;
            _elapsed = 0f;
            IsRolling = false;
        }

        /// <summary>Ends a roll at once, behind a black screen.</summary>
        public void Snap()
        {
            _shown = _session.Clock.Now.Minutes;
            IsRolling = false;
        }

        private void Update()
        {
            if (_session == null)
            {
                return;
            }

            if (IsRunning && !_session.IsClosed)
            {
                _elapsed += Time.deltaTime;
                if (_elapsed >= RealSecondsPerMinute)
                {
                    _elapsed -= RealSecondsPerMinute;
                    _session.Clock.Advance(1);
                }
            }

            float target = _session.Clock.Now.Minutes + (IsRunning ? _elapsed / RealSecondsPerMinute : 0f);
            float gap = target - _shown;
            if (gap <= 1.5f)
            {
                _shown = target;
                IsRolling = false;
                return;
            }

            if (!IsRolling)
            {
                IsRolling = true;
                _speed = gap / Mathf.Clamp(gap / 90f, 0.7f, LongestRoll);
            }

            _shown = Mathf.MoveTowards(_shown, target, Mathf.Max(_speed, gap) * Time.unscaledDeltaTime);
        }
    }
}
