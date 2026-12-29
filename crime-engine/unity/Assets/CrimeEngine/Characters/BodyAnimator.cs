using System;
using UnityEngine;
using UnityEngine.Animations;
using UnityEngine.Playables;

namespace CrimeEngine.Characters
{
    /// <summary>Blends the base movements of a body. Everything else is added on top of its result.</summary>
    public sealed class BodyAnimator : IDisposable
    {
        private static readonly int ClipCount = Enum.GetValues(typeof(BodyClip)).Length;

        private readonly float[] _weights = new float[ClipCount];
        private readonly float[] _targets = new float[ClipCount];
        private readonly AnimationClipPlayable[] _playables = new AnimationClipPlayable[ClipCount];
        private readonly bool[] _exists = new bool[ClipCount];
        private PlayableGraph _graph;
        private AnimationMixerPlayable _mixer;
        private float _fadeSpeed = 3f;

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
                // People who sit side by side must not breathe in step.
                _playables[index].SetTime(UnityEngine.Random.value * entry.Clip.length);
                _graph.Connect(_playables[index], 0, _mixer, index);
                _exists[index] = true;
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
            float walking = Mathf.Clamp01(speed / walkSpeed);
            float running = Mathf.Clamp01((speed - walkSpeed) / (runSpeed - walkSpeed));
            _targets[(int)BodyClip.StandIdle] = (1f - walking) * (1f - crouch);
            _targets[(int)BodyClip.Walk] = walking * (1f - running) * (1f - crouch);
            _targets[(int)BodyClip.Run] = running * (1f - crouch);
            _targets[(int)BodyClip.CrouchIdle] = (1f - walking) * crouch;
            _targets[(int)BodyClip.CrouchWalk] = walking * crouch;
            _fadeSpeed = 7f;

            // The feet must cover the ground at the speed of the body.
            double pace = Mathf.Max(0.35f, speed / Mathf.Lerp(walkSpeed, runSpeed, running));
            SetSpeed(BodyClip.Walk, pace);
            SetSpeed(BodyClip.Run, pace);
            SetSpeed(BodyClip.CrouchWalk, pace);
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
        }

        public void Dispose()
        {
            if (_graph.IsValid())
            {
                _graph.Destroy();
            }
        }

        private void SetSpeed(BodyClip clip, double speed)
        {
            if (_exists[(int)clip])
            {
                _playables[(int)clip].SetSpeed(speed);
            }
        }
    }
}
