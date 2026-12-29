using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// The hands of a wall clock. Two of them show the time of the case, the third one jumps with every tick, so that eyes
    /// and ears agree when an interview makes the clock run faster.
    /// </summary>
    public sealed class ClockHands : MonoBehaviour
    {
        private const float DegreesPerHour = 30f;
        private const float DegreesPerSecond = 6f;

        [SerializeField] private Transform hour;
        [SerializeField] private Transform minute;
        [SerializeField] private Transform second;
        [SerializeField, Tooltip("Points out of the dial towards the room, in the space of the parent of the hands. All hands point to twelve in the model.")]
        private Vector3 axis = Vector3.forward;

        private float _nextTick;
        private int _seconds;

        /// <summary>Set while something else decides when the clock ticks.</summary>
        public bool IsConducted { get; set; }

        /// <param name="time">Hour of the day, 0 to 24.</param>
        public void Show(float time)
        {
            hour.localRotation = Quaternion.AngleAxis(Mathf.Repeat(time, 12f) * DegreesPerHour, axis);
            minute.localRotation = Quaternion.AngleAxis(Mathf.Repeat(time, 1f) * 360f, axis);
        }

        /// <summary>Moves the second hand by one line.</summary>
        public void Tick()
        {
            _seconds = (_seconds + 1) % 60;
            second.localRotation = Quaternion.AngleAxis(_seconds * DegreesPerSecond, axis);
        }

        private void Update()
        {
            if (!IsConducted && Time.time >= _nextTick)
            {
                _nextTick = Time.time + 1f;
                Tick();
            }
        }
    }
}
