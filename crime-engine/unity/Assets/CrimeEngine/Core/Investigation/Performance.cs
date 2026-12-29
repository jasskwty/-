using System.Collections.Generic;

namespace CrimeEngine.Core.Investigation
{
    public enum EmotionKind
    {
        Neutral,
        Fear,
        Anger,
        Contempt,
        Sadness,
        Surprise,
        Relief
    }

    /// <summary>Small involuntary movements. Each one has a facial animation and a subtitle.</summary>
    public enum MicroExpressionKind
    {
        GazeAway,
        BlinkBurst,
        LipPress,
        BrowRaise,
        BrowFurrow,
        NostrilFlare,
        Swallow,
        SelfTouch,
        Smirk,
        Freeze,
        Exhale
    }

    public enum VoiceTone
    {
        Calm,
        Tense,
        Angry,
        Cold,
        Breaking
    }

    public sealed class FacialCue
    {
        public MicroExpressionKind Kind { get; set; }

        /// <summary>When it happens, as a fraction of the spoken line.</summary>
        public float At { get; set; }

        /// <summary>Seconds.</summary>
        public float Duration { get; set; }

        /// <summary>0..1.</summary>
        public float Intensity { get; set; }

        /// <summary>What an attentive observer sees, for players who prefer reading to watching.</summary>
        public string Caption { get; set; }
    }

    /// <summary>How a line is acted: the face, the eyes, the skin and the voice.</summary>
    public sealed class Performance
    {
        public EmotionKind Emotion { get; set; }

        /// <summary>0..1.</summary>
        public float EmotionIntensity { get; set; }

        /// <summary>0..1. How much of the time the eyes avoid the detective.</summary>
        public float GazeAversion { get; set; }

        public float BlinksPerMinute { get; set; } = 16f;

        /// <summary>0..1. Drives the skin smoothness.</summary>
        public float Sweat { get; set; }

        /// <summary>0..1. Small shaking of hands, head and voice.</summary>
        public float Tremor { get; set; }

        public VoiceTone Tone { get; set; }

        public List<FacialCue> Cues { get; set; } = new List<FacialCue>();
    }
}
