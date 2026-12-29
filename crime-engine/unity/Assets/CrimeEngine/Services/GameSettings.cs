using System;
using UnityEngine;

namespace CrimeEngine.Services
{
    public enum QualityTier
    {
        /// <summary>Chosen from the graphics card.</summary>
        Automatic,
        Performance,
        Balanced,
        Cinematic,
        RayTraced
    }

    /// <summary>Everything the player can change. Kept in the player preferences.</summary>
    [Serializable]
    public sealed class GameSettings
    {
        private const string Key = "CrimeEngine.Settings";

        public QualityTier Quality = QualityTier.Automatic;
        public int TargetFrameRate = 60;
        public bool MotionBlur = true;
        public bool FilmGrain = true;
        public float FieldOfView = 62f;

        public float LookSensitivity = 1f;
        public bool InvertY;
        public bool ThirdPerson;

        public float MasterVolume = 0.9f;
        public float MusicVolume = 0.6f;
        public float EffectsVolume = 0.9f;
        public float VoiceVolume = 1f;
        public float TextScale = 1f;

        /// <summary>Puts small gestures into words during an interview, for players who cannot make them out.</summary>
        public bool DescribeGestures = true;

        /// <summary>Lets the colleague suggest where to look next, beyond what is simply unfinished.</summary>
        public bool ShowHints = true;

        public bool UseServer = true;
        public string ServerUrl = "http://127.0.0.1:8787";
        public string ServerToken = string.Empty;

        public event Action Changed;

        public static GameSettings Load()
        {
            var settings = new GameSettings();
            string json = PlayerPrefs.GetString(Key, string.Empty);
            if (json.Length > 0)
            {
                JsonUtility.FromJsonOverwrite(json, settings);
            }

            return settings;
        }

        /// <summary>Stores the values and tells every system to apply them.</summary>
        public void Commit()
        {
            PlayerPrefs.SetString(Key, JsonUtility.ToJson(this));
            PlayerPrefs.Save();
            Changed?.Invoke();
        }
    }
}
