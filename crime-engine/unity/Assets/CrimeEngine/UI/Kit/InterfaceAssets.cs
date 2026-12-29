using System.Collections.Generic;
using CrimeEngine.Core.Model;
using TMPro;
using UnityEngine;

namespace CrimeEngine.UI
{
    /// <summary>Fonts and pictures of the interface, filled in by the project builder. Pictures are found by file name.</summary>
    public sealed class InterfaceAssets : ScriptableObject
    {
        public TMP_FontAsset textFont;
        public TMP_FontAsset boldFont;

        [Tooltip("Naskh, for reports, letters and judgments.")] public TMP_FontAsset documentFont;
        public Sprite[] sprites = System.Array.Empty<Sprite>();

        private Dictionary<string, Sprite> _byName;

        /// <summary>Null when there is no picture of that name.</summary>
        public Sprite Find(string spriteName)
        {
            if (_byName == null)
            {
                _byName = new Dictionary<string, Sprite>();
                foreach (Sprite sprite in sprites)
                {
                    _byName[sprite.name] = sprite;
                }
            }

            return _byName.TryGetValue(spriteName, out Sprite found) ? found : null;
        }

        public Sprite OfEvidence(string modelId)
        {
            return Find("ev_" + modelId);
        }

        public Sprite OfPerson(PersonView person)
        {
            AppearanceSpec look = person.Appearance;
            string cover = look.Headwear == HeadwearKind.None ? "0" : "1";
            return Find("pp_" + look.Gender + "_" + look.HeadVariant + "_" + look.SkinTone + "_" + cover);
        }
    }
}
