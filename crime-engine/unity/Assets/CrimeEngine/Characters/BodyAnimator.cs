using System;
using UnityEngine;
using UnityEngine.Animations;
using UnityEngine.Playables;

namespace CrimeEngine.Characters
{
    /// <summary>Blends the base movements of a body. Everything else is added on top of its result.</summary>
    public sealed class BodyAnimator : IDisposable
    {
        /// <summary>Below this share of the walking speed a body still sways between standing and walking.</summary>
        private const float FullStride = 0.55f;

        private static readonly int ClipCount = Enum.GetValues(typeof(BodyClip)).Length;
        private static readonly BodyClip[] Gaits = { BodyClip.Walk, BodyClip.Run, BodyClip.CrouchWalk };

        private readonly float[] _weights = new float[ClipCount];
        private readonly float[] _targets = new float[ClipCount];
        private readonly AnimationClipPlayable[] _playables = new AnimationClipPlayable[ClipCount];
        private readonly bool[] _exists = new bool[ClipCount];
        private readonly float[] _lengths = new float[ClipCount];
        private PlayableGraph _graph;
        private AnimationMixerPlayable _mixer;
        private float _fadeSpeed = 3f;
        private float _pace;
        private float _step;

        public BodyAnimator(Animator animator, CharacterClips clips)
        {
            animator.applyRootMotion = false;
            animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
            _graph = PlayableGraph.Create(animator.name);
            _mixer = AnimationMixerPlayable.Create(_graph, ClipCount);
            foreach (CharacterClips.Entry entry in clips.entries)
            {
                int index = (int)entry.Id;
                if (entry.Clip == null || _exists[index])
                {
                    continue;
                }

                _playables[index] = AnimationClipPlayable.Create(_graph, entry.Clip);
                _playables[index].SetApplyFootIK(false);
                _lengths[index] = entry.Clip.length;
                // People who sit side by side must not breathe in step.
                _playables[index].SetTime(UnityEngine.Random.value * entry.Clip.length);
                _graph.Connect(_playables[index], 0, _mixer, index);
                _exists[index] = true;
            }

            foreach (BodyClip gait in Gaits)
            {
                if (_exists[(int)gait])
                {
                    _playables[(int)gait].SetSpeed(0d);
                }
            }

            AnimationPlayableOutput output = AnimationPlayableOutput.Create(_graph, "Body", animator);
            output.SetSourcePlayable(_mixer);
            _graph.Play();
        }

        /// <summary>Changes to one movement.</summary>
        public void Play(BodyClip clip, float seconds)
        {
            Array.Clear(_targets, 0, ClipCount);
            _targets[(int)clip] = 1f;
            _fadeSpeed = 1f / Mathf.Max(0.01f, seconds);
        }

        /// <summary>Mixes standing, walking and running.</summary>
        /// <param name="speed">Metres per second.</param>
        /// <param name="walkSpeed">Speed at which the walk was animated.</param>
        /// <param name="runSpeed">Speed at which the run was animated.</param>
        /// <param name="crouch">0 upright, 1 crouched.</param>
        public void Move(float speed, float walkSpeed, float runSpeed, float crouch)
        {
            float walking = Mathf.Clamp01(speed / (walkSpeed * FullStride));
            float running = Mathf.Clamp01((speed - walkSpeed) / (runSpeed - walkSpeed));
            _targets[(int)BodyClip.StandIdle] = (1f - walking) * (1f - crouch);
            _targets[(int)BodyClip.Walk] = walking * (1f - running) * (1f - crouch);
            _targets[(int)BodyClip.Run] = running * (1f - crouch);
            _targets[(int)BodyClip.CrouchIdle] = (1f - walking) * crouch;
            _targets[(int)BodyClip.CrouchWalk] = walking * crouch;
            _fadeSpeed = 7f;

            // The feet must cover the ground at the speed of the body. Standing takes its share from the stride.
            float stride = Mathf.Lerp(walkSpeed, runSpeed, running) * Mathf.Max(0.2f, walking);
            float length = Mathf.Lerp(LengthOf(BodyClip.Walk), LengthOf(BodyClip.Run), running);
            _pace = speed > 0.02f ? speed / stride / Mathf.Lerp(length, LengthOf(BodyClip.CrouchWalk), crouch) : 0f;
        }

        public void Tick(float deltaTime)
        {
            float total = 0f;
            for (int i = 0; i < ClipCount; i++)
            {
                _weights[i] = Mathf.MoveTowards(_weights[i], _exists[i] ? _targets[i] : 0f, _fadeSpeed * deltaTime);
                total += _weights[i];
            }

            for (int i = 0; i < ClipCount; i++)
            {
                if (_exists[i])
                {
                    _mixer.SetInputWeight(i, total > 0f ? _weights[i] / total : 0f);
                }
            }

            // All ways of walking share one step, or the legs would work against each other while they are mixed.
            _step = Mathf.Repeat(_step + _pace * deltaTime, 1f);
            foreach (BodyClip gait in Gaits)
            {
                if (_exists[(int)gait])
                {
                    _playables[(int)gait].SetTime(_step * _lengths[(int)gait]);
                }
            }
        }

        public void Dispose()
        {
            if (_graph.IsValid())
            {
                _graph.Destroy();
            }
        }

        private float LengthOf(BodyClip clip)
        {
            return _exists[(int)clip] ? _lengths[(int)clip] : 1f;
        }
    }
}
