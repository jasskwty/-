using System.Collections.Generic;
using CrimeEngine.Core.Model;
using UnityEngine;
using UnityEngine.Rendering;

namespace CrimeEngine.Characters
{
    /// <summary>
    /// Turns the shared model of a gender into one person: it picks the head, hair, clothes and colours and hides the rest.
    /// </summary>
    public sealed class CharacterWardrobe
    {
        private static readonly int BaseColor = Shader.PropertyToID("_BaseColor");
        private static readonly int SmoothnessMax = Shader.PropertyToID("_SmoothnessRemapMax");

        private static readonly Color[] SkinTones =
        {
            new Color(1f, 0.94f, 0.89f), new Color(0.93f, 0.82f, 0.73f), new Color(0.79f, 0.66f, 0.56f), new Color(0.53f, 0.43f, 0.37f)
        };

        private static readonly Dictionary<OutfitKind, Color[]> Fabrics = new Dictionary<OutfitKind, Color[]>
        {
            [OutfitKind.Suit] = Colors(0x23262B, 0x1D2538, 0x3A3D42, 0x2E2823, 0x20302C, 0x15171B),
            [OutfitKind.ShirtAndTrousers] = Colors(0xC9D2DC, 0x5B7288, 0xE3DED4, 0x6C4A44, 0x46584C, 0x8A8F96),
            [OutfitKind.Dishdasha] = Colors(0xE9E6DE, 0xF1EFEA, 0xD8D0C0, 0xBFC3C6, 0xE2DCCB, 0x9C948A),
            [OutfitKind.Abaya] = Colors(0x131316, 0x1A1C26, 0x261C24, 0x1C2422, 0x2B2724, 0x101014),
            [OutfitKind.Workwear] = Colors(0x2F4358, 0x4A4F45, 0x6A5B43, 0x3B3F44, 0x57402E, 0x274447)
        };

        private readonly GameObject _model;
        private readonly CharacterRig _rig;
        private readonly List<Material> _materials = new List<Material>();
        private Material _faceSkin;
        private float _drySkin;

        public CharacterWardrobe(GameObject model, CharacterRig rig)
        {
            _model = model;
            _rig = rig;
        }

        /// <summary>The visible head after <see cref="Dress"/>.</summary>
        public SkinnedMeshRenderer Head { get; private set; }

        public Transform LeftEye { get; private set; }

        public Transform RightEye { get; private set; }

        /// <summary>0 is dry, 1 is covered in sweat.</summary>
        public float Sweat
        {
            set
            {
                if (_faceSkin != null)
                {
                    _faceSkin.SetFloat(SmoothnessMax, Mathf.Lerp(_drySkin, 0.88f, Mathf.Clamp01(value)));
                }
            }
        }

        public void Dress(AppearanceSpec spec)
        {
            string variant = "_" + spec.HeadVariant;
            bool isCovered = spec.Headwear != HeadwearKind.None;
            foreach (Renderer renderer in _model.GetComponentsInChildren<Renderer>(true))
            {
                renderer.gameObject.SetActive(IsWorn(renderer.name, spec, variant, isCovered));
            }

            Head = _rig.Find("Head" + variant).GetComponent<SkinnedMeshRenderer>();
            LeftEye = _rig.Find("EyeL" + variant);
            RightEye = _rig.Find("EyeR" + variant);
            Color[] fabrics = Fabrics[spec.Outfit];
            foreach (Renderer renderer in _model.GetComponentsInChildren<Renderer>(false))
            {
                Paint(renderer, SkinTones[spec.SkinTone % SkinTones.Length], fabrics[spec.ColorVariant % fabrics.Length], spec.Age);
            }
        }

        /// <summary>Hides everything above the neck but keeps its shadow.</summary>
        public void SetHeadVisible(bool visible)
        {
            foreach (Renderer renderer in _model.GetComponentsInChildren<Renderer>(false))
            {
                bool isHead = !renderer.name.StartsWith("Outfit_", System.StringComparison.Ordinal) && !renderer.name.StartsWith("Body", System.StringComparison.Ordinal);
                if (isHead)
                {
                    renderer.shadowCastingMode = visible ? ShadowCastingMode.On : ShadowCastingMode.ShadowsOnly;
                }
            }
        }

        /// <summary>Frees the materials this person owns.</summary>
        public void Release()
        {
            foreach (Material material in _materials)
            {
                Object.Destroy(material);
            }

            _materials.Clear();
        }

        private static bool IsWorn(string name, AppearanceSpec spec, string variant, bool isCovered)
        {
            if (name.StartsWith("Outfit_", System.StringComparison.Ordinal))
            {
                return name.StartsWith("Outfit_" + spec.Outfit, System.StringComparison.Ordinal);
            }

            if (name.StartsWith("Headwear_", System.StringComparison.Ordinal))
            {
                return isCovered && name.StartsWith("Headwear_" + spec.Headwear, System.StringComparison.Ordinal);
            }

            if (name.StartsWith("Hair_", System.StringComparison.Ordinal))
            {
                return !isCovered && name.EndsWith(variant, System.StringComparison.Ordinal);
            }

            return name.StartsWith("Body", System.StringComparison.Ordinal) || name.EndsWith(variant, System.StringComparison.Ordinal);
        }

        /// <summary>Material names say what they are: skin, tinted fabric, hair or anything with a fixed colour.</summary>
        private void Paint(Renderer renderer, Color skin, Color fabric, int age)
        {
            Material[] materials = renderer.materials;
            _materials.AddRange(materials);
            foreach (Material material in materials)
            {
                if (material.name.Contains("Skin"))
                {
                    material.SetColor(BaseColor, skin);
                    if (renderer == Head)
                    {
                        _faceSkin = material;
                        _drySkin = material.GetFloat(SmoothnessMax);
                    }
                }
                else if (material.name.Contains("FabricTint"))
                {
                    material.SetColor(BaseColor, fabric);
                }
                else if (material.name.Contains("Hair"))
                {
                    float gray = Mathf.InverseLerp(42f, 72f, age);
                    material.SetColor(BaseColor, Color.Lerp(material.GetColor(BaseColor), new Color(0.62f, 0.6f, 0.58f), gray * gray));
                }
            }
        }

        private static Color[] Colors(params int[] values)
        {
            var colors = new Color[values.Length];
            for (int i = 0; i < values.Length; i++)
            {
                colors[i] = new Color(((values[i] >> 16) & 255) / 255f, ((values[i] >> 8) & 255) / 255f, (values[i] & 255) / 255f);
            }

            return colors;
        }
    }
}
