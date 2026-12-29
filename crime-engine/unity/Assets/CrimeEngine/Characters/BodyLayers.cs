using UnityEngine;

namespace CrimeEngine.Characters
{
    /// <summary>Breath, trembling, raised shoulders and leaning, added to whatever the body is doing.</summary>
    public sealed class BodyLayers
    {
        private const float Response = 2.5f;

        private readonly CharacterRig _rig;
        private readonly float _seed;
        private float _phase;
        private float _lean;
        private float _shoulders;
        private float _tremor;
        private float _breath = 14f;
        private float _beat;

        public BodyLayers(CharacterRig rig)
        {
            _rig = rig;
            _seed = Random.value * 50f;
            _phase = Random.value * Mathf.PI * 2f;
        }

        public float BreathsPerMinute { get; set; } = 14f;

        /// <summary>Degrees. Positive leans towards the other person.</summary>
        public float Lean { get; set; }

        /// <summary>Degrees by which the back bends forward at once, for a body that follows the view of the player.</summary>
        public float Bend { get; set; }

        /// <summary>0 to 1.</summary>
        public float ShoulderTension { get; set; }

        /// <summary>0 to 1.</summary>
        public float Tremor { get; set; }

        /// <summary>A frozen body holds its breath.</summary>
        public bool IsFrozen { get; set; }

        /// <summary>0 to 1 while speaking. The body stresses words with small movements.</summary>
        public float SpeechEnergy { get; set; }

        public void Tick(float deltaTime)
        {
            float follow = 1f - Mathf.Exp(-Response * deltaTime);
            _lean = Mathf.Lerp(_lean, Lean, follow);
            _shoulders = Mathf.Lerp(_shoulders, ShoulderTension, follow);
            _tremor = Mathf.Lerp(_tremor, Tremor, follow);
            _breath = Mathf.Lerp(_breath, IsFrozen ? 1f : BreathsPerMinute, follow);
            _beat = Mathf.Lerp(_beat, SpeechEnergy, 1f - Mathf.Exp(-6f * deltaTime));
            _phase = Mathf.Repeat(_phase + deltaTime * _breath / 60f * Mathf.PI * 2f, Mathf.PI * 2f);

            Vector3 right = _rig.Root.right;
            Vector3 forward = _rig.Root.forward;
            float now = Time.time;
            float inhale = Mathf.Sin(_phase);
            float sway = (Mathf.PerlinNoise(now * 0.17f, _seed) - 0.5f) * 2f;

            float lean = (_lean + Bend) * 0.5f;
            _rig.Spine.rotation = Quaternion.AngleAxis(lean, right) * Quaternion.AngleAxis(sway * 1.2f, forward) * _rig.Spine.rotation;
            _rig.Chest.rotation = Quaternion.AngleAxis(lean - inhale * 0.8f + _beat * 1.5f, right) * _rig.Chest.rotation;

            float raise = _shoulders * 7f + inhale * (0.7f + _shoulders) + _beat * 1.2f;
            _rig.LeftShoulder.rotation = Quaternion.AngleAxis(-raise, forward) * _rig.LeftShoulder.rotation;
            _rig.RightShoulder.rotation = Quaternion.AngleAxis(raise, forward) * _rig.RightShoulder.rotation;
            if (_tremor > 0.01f && !IsFrozen)
            {
                Shake(_rig.LeftArm.End, now, _seed);
                Shake(_rig.RightArm.End, now, _seed + 11f);
            }
        }

        private void Shake(Transform hand, float now, float channel)
        {
            float x = Mathf.PerlinNoise(now * 11f, channel) - 0.5f;
            float z = Mathf.PerlinNoise(now * 13f, channel + 3f) - 0.5f;
            hand.rotation = Quaternion.AngleAxis(x * 5f * _tremor, _rig.Root.right) * Quaternion.AngleAxis(z * 5f * _tremor, _rig.Root.forward) * hand.rotation;
        }
    }
}
