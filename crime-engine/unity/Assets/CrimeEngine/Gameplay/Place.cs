using System;
using System.Collections.Generic;
using CrimeEngine.Audio;
using CrimeEngine.Core.Model;
using CrimeEngine.Rendering;
using UnityEngine;
using UnityEngine.Rendering.HighDefinition;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// One environment scene. The project builder fills in every field from the markers that were placed in Blender.
    /// </summary>
    public sealed class Place : MonoBehaviour
    {
        /// <summary>A spot where an item of evidence can lie.</summary>
        [Serializable]
        public struct EvidencePoint
        {
            public AnchorKind Kind;
            public int Slot;

            /// <summary>Its up axis points away from the surface.</summary>
            public Transform Point;

            /// <summary>What hides the spot, or null.</summary>
            public Openable Cover;

            /// <summary>Where prints lie that somebody left on the closed door, or null when they are inside.</summary>
            public Transform Outside;
        }

        /// <summary>Alternatives of which only one is shown, so that two flats built from the same rooms differ.</summary>
        [Serializable]
        public struct Variation
        {
            public GameObject[] Options;
        }

        /// <summary>A surface that takes one of several colours.</summary>
        [Serializable]
        public struct TintVariation
        {
            public Renderer Target;
            public int MaterialIndex;
            public Color[] Colors;
        }

        /// <summary>A bulb or a shade that only glows while people have their lamps on.</summary>
        [Serializable]
        public struct GlowingPart
        {
            public Renderer Target;
            public int MaterialIndex;
        }

        /// <summary>A lamp that hums as long as it shines.</summary>
        [Serializable]
        public struct HummingLamp
        {
            public FlickeringLight Lamp;
            public LoopEmitter Hum;
        }

        /// <summary>Lamps are switched on when it gets darker than this.</summary>
        private const float LampDarkness = 0.45f;

        /// <summary>How far the daylight may change before the reflections are drawn again.</summary>
        private const float ReflectionStep = 0.05f;

        private static readonly int BaseColor = Shader.PropertyToID("_BaseColor");
        private static readonly int EmissiveColor = Shader.PropertyToID("_EmissiveColor");

        [SerializeField] private EnvironmentKind environment;
        [SerializeField] private DayCycle day;
        [SerializeField] private Transform spawn;
        [SerializeField] private EvidencePoint[] evidencePoints = Array.Empty<EvidencePoint>();
        [SerializeField, Tooltip("Views for the menu and for arriving.")] private Transform[] views = Array.Empty<Transform>();
        [SerializeField] private Transform suspectSeat;
        [SerializeField] private Transform detectiveSeat;
        [SerializeField] private ClockHands wallClock;
        [SerializeField] private LoopEmitter[] loops = Array.Empty<LoopEmitter>();
        [SerializeField] private HummingLamp[] hummingLamps = Array.Empty<HummingLamp>();
        [SerializeField, Tooltip("Shown only in rain.")] private GameObject[] rain = Array.Empty<GameObject>();
        [SerializeField, Tooltip("Lamps that people switch on when it gets dark.")] private Light[] eveningLamps = Array.Empty<Light>();
        [SerializeField, Tooltip("What glows on them, and on the street lamps outside.")] private GlowingPart[] eveningGlows = Array.Empty<GlowingPart>();
        [SerializeField, Tooltip("Stand in for reflected light where the card does not compute it.")] private CompanionLight[] bounceLights = Array.Empty<CompanionLight>();
        [SerializeField] private HDAdditionalReflectionData[] probes = Array.Empty<HDAdditionalReflectionData>();
        [SerializeField, Tooltip("Set by the light baker once light probes know the reflected light of the lamps.")] private bool hasBakedLight;
        [SerializeField] private Curtain[] curtains = Array.Empty<Curtain>();
        [SerializeField] private Variation[] variations = Array.Empty<Variation>();
        [SerializeField] private TintVariation[] tints = Array.Empty<TintVariation>();
        [SerializeField, Range(0f, 1f)] private float reverb = 0.4f;

        private bool _isRaining;
        private bool? _areLampsOn;
        private float _reflectedDarkness = float.NegativeInfinity;

        public EnvironmentKind Environment => environment;

        public Transform Spawn => spawn;

        public IReadOnlyList<Transform> Views => views;

        public Transform SuspectSeat => suspectSeat;

        public Transform DetectiveSeat => detectiveSeat;

        public ClockHands WallClock => wallClock;

        /// <summary>0 is a carpeted flat, 1 an empty hall.</summary>
        public float Reverb => reverb;

        /// <summary>Prepares the scene for one visit.</summary>
        /// <param name="player">Plays the steady sounds.</param>
        /// <param name="listener">The ears of the player.</param>
        /// <param name="visitor">The body of the detective, for everything that gives way to it.</param>
        /// <param name="variationSeed">Decides furniture and colours that differ between places of one kind.</param>
        /// <param name="isRaining">Whether rain runs down the windows.</param>
        public void Enter(SoundPlayer player, Transform listener, CapsuleCollider visitor, int variationSeed, bool isRaining)
        {
            _isRaining = isRaining;
            foreach (GameObject item in rain)
            {
                item.SetActive(isRaining);
            }

            foreach (LoopEmitter loop in loops)
            {
                bool isRain = loop.Loop == LoopId.RainWindow || loop.Loop == LoopId.RainRoof;
                loop.gameObject.SetActive(!isRain || isRaining);
                if (loop.gameObject.activeSelf)
                {
                    loop.Begin(player, listener);
                }
            }

            foreach (Curtain curtain in curtains)
            {
                curtain.Feel(visitor);
            }

            Vary(new System.Random(variationSeed));
        }

        /// <summary>Tells the place who takes care of reflected light.</summary>
        /// <param name="hasGlobalIllumination">Whether the graphics card computes it in every frame.</param>
        public void ApplyGraphics(bool hasGlobalIllumination)
        {
            bool isComputed = hasGlobalIllumination || hasBakedLight;
            day.SetSkyOcclusion(isComputed);
            foreach (CompanionLight bounce in bounceLights)
            {
                bounce.IsNeeded = !isComputed;
            }

            DrawReflections();
        }

        public void ApplyTime(float hour)
        {
            day.Apply(hour, _isRaining);
            wallClock.Show(hour);
            bool isSwitched = SwitchLamps(day.Darkness > LampDarkness);
            if (isSwitched || Mathf.Abs(day.Darkness - _reflectedDarkness) > ReflectionStep)
            {
                DrawReflections();
            }
        }

        /// <summary>How restless the lamps are, 0 to 1.</summary>
        public void SetUnrest(float unrest)
        {
            foreach (HummingLamp lamp in hummingLamps)
            {
                lamp.Lamp.Unrest = unrest;
            }
        }

        public bool TryFindPoint(AnchorKind kind, int slot, out EvidencePoint point)
        {
            int index = Array.FindIndex(evidencePoints, p => p.Kind == kind && p.Slot == slot);
            point = index < 0 ? default : evidencePoints[index];
            return index >= 0;
        }

        private void Update()
        {
            foreach (HummingLamp lamp in hummingLamps)
            {
                lamp.Hum.Level = lamp.Lamp.Level;
            }
        }

        /// <returns>True when this changed anything.</returns>
        private bool SwitchLamps(bool areOn)
        {
            if (_areLampsOn == areOn)
            {
                return false;
            }

            _areLampsOn = areOn;
            foreach (Light lamp in eveningLamps)
            {
                lamp.enabled = areOn;
            }

            var dark = new MaterialPropertyBlock();
            dark.SetColor(EmissiveColor, Color.black);
            foreach (GlowingPart part in eveningGlows)
            {
                part.Target.SetPropertyBlock(areOn ? null : dark, part.MaterialIndex);
            }

            return true;
        }

        private void DrawReflections()
        {
            _reflectedDarkness = day.Darkness;
            foreach (HDAdditionalReflectionData probe in probes)
            {
                probe.RequestRenderNextUpdate();
            }
        }

        private void Vary(System.Random random)
        {
            foreach (Variation variation in variations)
            {
                int chosen = random.Next(variation.Options.Length);
                for (int i = 0; i < variation.Options.Length; i++)
                {
                    variation.Options[i].SetActive(i == chosen);
                }
            }

            foreach (TintVariation tint in tints)
            {
                var block = new MaterialPropertyBlock();
                tint.Target.GetPropertyBlock(block, tint.MaterialIndex);
                block.SetColor(BaseColor, tint.Colors[random.Next(tint.Colors.Length)]);
                tint.Target.SetPropertyBlock(block, tint.MaterialIndex);
            }
        }
    }
}
