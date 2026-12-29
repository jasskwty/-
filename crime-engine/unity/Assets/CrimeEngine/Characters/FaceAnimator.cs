using System;
using System.Collections.Generic;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Staging;
using UnityEngine;

namespace CrimeEngine.Characters
{
    /// <summary>
    /// Drives the 52 shapes of a face. A slow layer carries the mood, a fast one the flashes that betray it, and speech,
    /// eyelids and gaze are laid on top.
    /// </summary>
    public sealed class FaceAnimator
    {
        private const float MoodSpeed = 3.2f;
        private const float BlinkClose = 0.07f;
        private const float BlinkOpen = 0.13f;

        private readonly SkinnedMeshRenderer _renderer;
        private readonly int[] _index = new int[FacePoses.ShapeCount];
        private readonly float[] _mood = new float[FacePoses.ShapeCount];
        private readonly float[] _weights = new float[FacePoses.ShapeCount];
        private readonly float[] _sounds = new float[FacePoses.MouthShapeCount];
        private readonly List<Flash> _flashes = new List<Flash>();
        private readonly float _seed;
        private float _blinkStart = -1f;
        private float _nextBlink;
        private int _burst;

        public FaceAnimator(SkinnedMeshRenderer renderer)
        {
            _renderer = renderer;
            _seed = UnityEngine.Random.value * 100f;
            Mesh mesh = renderer.sharedMesh;
            var byName = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            for (int i = 0; i < mesh.blendShapeCount; i++)
            {
                // Some exporters put the name of the mesh in front.
                string name = mesh.GetBlendShapeName(i);
                byName[name.Substring(name.LastIndexOf('.') + 1)] = i;
            }

            foreach (FaceShape shape in Enum.GetValues(typeof(FaceShape)))
            {
                _index[(int)shape] = byName.TryGetValue(shape.ToString(), out int index) ? index : -1;
            }
        }

        public EmotionKind Emotion { get; set; }

        /// <summary>0 to 1.</summary>
        public float Intensity { get; set; }

        public float BlinksPerMinute { get; set; } = 14f;

        /// <summary>The mouth movement of the running line, or null.</summary>
        public SpeechTrack Speech { get; set; }

        /// <summary>Position in <see cref="Speech"/> in seconds.</summary>
        public float SpeechTime { get; set; }

        /// <summary>0 to 1, how far the mouth is open for speech. Gestures follow it.</summary>
        public float SpeechEnergy { get; private set; }

        /// <summary>Lets a feeling cross the face.</summary>
        public void Play(MicroExpressionKind kind, float duration, float intensity)
        {
            _flashes.Add(new Flash { Pose = FacePoses.Of(kind), Start = Time.time, Duration = Mathf.Max(0.12f, duration), Intensity = intensity });
            if (kind == MicroExpressionKind.BlinkBurst)
            {
                _burst = Mathf.Max(3, Mathf.RoundToInt(6f * intensity));
                _nextBlink = 0f;
            }
        }

        public void Blink()
        {
            if (_blinkStart < 0f)
            {
                _blinkStart = Time.time;
            }
        }

        /// <param name="look">Direction of the eyes, right and up positive, -1 to 1.</param>
        /// <param name="deltaTime">Seconds since the last frame.</param>
        public void Tick(Vector2 look, float deltaTime)
        {
            float now = Time.time;
            float follow = 1f - Mathf.Exp(-MoodSpeed * deltaTime);
            float[] emotion = FacePoses.Of(Emotion);
            SampleSpeech();
            for (int i = 0; i < _weights.Length; i++)
            {
                _mood[i] = Mathf.Lerp(_mood[i], emotion[i] * Intensity, follow);
                _weights[i] = _mood[i] * (FacePoses.IsMouth(i) ? 1f - 0.55f * SpeechEnergy : 1f);
            }

            for (int i = _flashes.Count - 1; i >= 0; i--)
            {
                float t = (now - _flashes[i].Start) / _flashes[i].Duration;
                if (t >= 1f)
                {
                    _flashes.RemoveAt(i);
                    continue;
                }

                // A flash appears at once and fades more slowly.
                float strength = _flashes[i].Intensity * (t < 0.2f ? t / 0.2f : Mathf.SmoothStep(1f, 0f, (t - 0.2f) / 0.8f));
                Add(_flashes[i].Pose, strength);
            }

            for (int i = 0; i < _sounds.Length; i++)
            {
                if (_sounds[i] > 0f)
                {
                    Add(FacePoses.Of((MouthShape)i), _sounds[i]);
                }
            }

            AddIdle(now);
            AddGaze(look);
            AddBlink(now);
            for (int i = 0; i < _weights.Length; i++)
            {
                if (_index[i] >= 0)
                {
                    _renderer.SetBlendShapeWeight(_index[i], Mathf.Clamp01(_weights[i]) * 100f);
                }
            }
        }

        private void SampleSpeech()
        {
            Array.Clear(_sounds, 0, _sounds.Length);
            Speech?.Sample(SpeechTime, _sounds);
            float open = _sounds[(int)MouthShape.Open] + 0.6f * (_sounds[(int)MouthShape.Wide] + _sounds[(int)MouthShape.Round]) + 0.4f * _sounds[(int)MouthShape.Back];
            SpeechEnergy = Mathf.Lerp(SpeechEnergy, Mathf.Clamp01(open), 0.35f);
        }

        /// <summary>No face is ever perfectly still or perfectly symmetric.</summary>
        private void AddIdle(float now)
        {
            _weights[(int)FaceShape.BrowInnerUp] += 0.05f * Mathf.PerlinNoise(now * 0.4f, _seed);
            _weights[(int)FaceShape.MouthPressLeft] += 0.06f * Mathf.PerlinNoise(now * 0.3f, _seed + 5f);
            _weights[(int)FaceShape.MouthPressRight] += 0.06f * Mathf.PerlinNoise(now * 0.3f, _seed + 9f);
            _weights[(int)FaceShape.EyeSquintLeft] += 0.05f * Mathf.PerlinNoise(now * 0.5f, _seed + 13f);
            _weights[(int)FaceShape.EyeSquintRight] += 0.05f * Mathf.PerlinNoise(now * 0.5f, _seed + 17f);
        }

        private void AddGaze(Vector2 look)
        {
            float up = Mathf.Max(0f, look.y);
            float down = Mathf.Max(0f, -look.y);
            float right = Mathf.Max(0f, look.x);
            float left = Mathf.Max(0f, -look.x);
            _weights[(int)FaceShape.EyeLookUpLeft] += up;
            _weights[(int)FaceShape.EyeLookUpRight] += up;
            _weights[(int)FaceShape.EyeLookDownLeft] += down;
            _weights[(int)FaceShape.EyeLookDownRight] += down;
            _weights[(int)FaceShape.EyeLookOutRight] += right;
            _weights[(int)FaceShape.EyeLookInLeft] += right;
            _weights[(int)FaceShape.EyeLookOutLeft] += left;
            _weights[(int)FaceShape.EyeLookInRight] += left;
        }

        private void AddBlink(float now)
        {
            if (_blinkStart < 0f && now >= _nextBlink)
            {
                _blinkStart = now;
            }

            if (_blinkStart < 0f)
            {
                return;
            }

            float time = now - _blinkStart;
            float closed = time < BlinkClose ? time / BlinkClose : 1f - Mathf.SmoothStep(0f, 1f, (time - BlinkClose) / BlinkOpen);
            if (time >= BlinkClose + BlinkOpen)
            {
                _blinkStart = -1f;
                _burst = Mathf.Max(0, _burst - 1);
                _nextBlink = now + (_burst > 0 ? 0.09f : 60f / Mathf.Max(2f, BlinksPerMinute) * UnityEngine.Random.Range(0.5f, 1.5f));
                return;
            }

            _weights[(int)FaceShape.EyeBlinkLeft] = Mathf.Max(_weights[(int)FaceShape.EyeBlinkLeft], closed);
            _weights[(int)FaceShape.EyeBlinkRight] = Mathf.Max(_weights[(int)FaceShape.EyeBlinkRight], closed);
        }

        private void Add(float[] pose, float strength)
        {
            for (int i = 0; i < pose.Length; i++)
            {
                _weights[i] += pose[i] * strength;
            }
        }

        private struct Flash
        {
            public float[] Pose;
            public float Start;
            public float Duration;
            public float Intensity;
        }
    }
}
