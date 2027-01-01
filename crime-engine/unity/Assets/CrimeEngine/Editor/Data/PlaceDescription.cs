using System;
using System.Collections.Generic;
using CrimeEngine.Audio;
using CrimeEngine.Core.Model;
using CrimeEngine.Gameplay;
using UnityEngine;

namespace CrimeEngine.Editor
{
    /// <summary>Everything about a place that is no geometry. Lengths are metres, all points lie in the space of the scene.</summary>
    internal sealed class PlaceDescription
    {
        public EnvironmentKind Environment;
        public PointMark[] Points = Array.Empty<PointMark>();
        public OpenablePart[] Openables = Array.Empty<OpenablePart>();
        public LampMark[] Lamps = Array.Empty<LampMark>();
        public LoopMark[] Loops = Array.Empty<LoopMark>();
        public ViewMark[] Views = Array.Empty<ViewMark>();
        public WorkstationMark[] Workstations = Array.Empty<WorkstationMark>();

        /// <summary>Groups of alternatives, of which one is shown. Each alternative names its objects.</summary>
        public string[][][] Variations = Array.Empty<string[][]>();
        public TintMark[] Tints = Array.Empty<TintMark>();
        public string[] Rain = Array.Empty<string>();
        public string[] Cloth = Array.Empty<string>();
        public string[] Loose = Array.Empty<string>();
        public string[] NoCollider = Array.Empty<string>();
        public string[] NoShadow = Array.Empty<string>();
        public string[] Moving = Array.Empty<string>();
        public string[] Outside = Array.Empty<string>();
        public SurfaceMark[] Surfaces = Array.Empty<SurfaceMark>();
        public ProbeMark[] Probes = Array.Empty<ProbeMark>();
        public Mark Spawn;
        public Mark SuspectSeat;
        public Mark DetectiveSeat;
        public Mark TableTop;
        public float Haze;
        public float Reverb;
        public float Exposure;

        /// <summary>Share of the light of the lamps that comes back from the room, measured in path traced pictures of it.</summary>
        public float Reflection;
        public float Balance;
    }

    internal class Mark
    {
        public Vector3 At;
        public Vector3 Up;
        public Vector3 Forward;

        public Quaternion Rotation => Quaternion.LookRotation(Forward, Up);
    }

    /// <summary>A spot where evidence can lie.</summary>
    internal sealed class PointMark : Mark
    {
        public AnchorKind Kind;
        public int Slot;

        /// <summary>The moving part the spot belongs to, for example a drawer.</summary>
        public string Part;

        /// <summary>The part that hides the spot while it is closed.</summary>
        public string Cover;

        /// <summary>The same spot on the closed door, for prints.</summary>
        public Mark Outside;
    }

    internal sealed class OpenablePart
    {
        public string Part;
        public Openable.MotionKind Motion;
        public Vector3 Axis;
        public float Amount;
        public string Noun;
        public float Seconds;
        public string Open;
        public string Close;
    }

    internal enum LampKind
    {
        Point,
        Spot,
        Rectangle,
        Tube
    }

    internal sealed class LampMark
    {
        public LampKind Kind;
        public Vector3 At;
        public Vector3 To;

        /// <summary>The long side of tubes and rectangles.</summary>
        public Vector3 Along;
        public float Lumen;
        public float Kelvin;

        /// <summary>Radius of a bulb, or length and width.</summary>
        public Vector2 Size;
        public float Angle;

        /// <summary>The fully lit part of the cone in percent.</summary>
        public float Inner;
        public float Range;
        public float Near;
        public bool Shadows;

        /// <summary>How strongly the beam shows in the air.</summary>
        public float Haze;

        /// <summary>Only on when it is dark outside.</summary>
        public bool Evening;
        public bool Hum;

        /// <summary>Seconds between two episodes and how far the light drops. Null for a steady lamp.</summary>
        public Vector2? Flicker;

        /// <summary>The object that glows with the lamp.</summary>
        public string Glow;

        /// <summary>Replaces the colour temperature.</summary>
        public Color? Color;
    }

    internal sealed class LoopMark
    {
        public LoopId Loop;
        public Vector3 At;
        public float Volume;
        public float Near;
        public float Far;
    }

    internal sealed class ViewMark
    {
        public Vector3 At;
        public Vector3 To;

        /// <summary>Focal length of the Blender preview. The menu has its own.</summary>
        public float Lens;
    }

    internal sealed class WorkstationMark
    {
        public ScreenKind Screen;
        public string Prompt;
        public Vector3 At;
        public Vector3 Size;
        public Vector3 Handle;
    }

    internal sealed class TintMark
    {
        public string Object;
        public string Material;
        public Color[] Colors = Array.Empty<Color>();
    }

    internal sealed class SurfaceMark
    {
        public string Object;
        public SoundId Sound;
    }

    internal sealed class ProbeMark
    {
        public Vector3 At;
        public Vector3 Size;
    }

    /// <summary>How the tools are held.</summary>
    internal sealed class ToolTable
    {
        public ToolEntry[] Tools = Array.Empty<ToolEntry>();
    }

    internal sealed class ToolEntry
    {
        public ToolKind Tool;

        /// <summary>Right, up and forward of the eye.</summary>
        public Vector3 Offset;
        public float Curl;
        public float Thumb;
        public Vector3 Elbow;
    }

    /// <summary>The borders of sprites that can be stretched, in pixels.</summary>
    internal sealed class SpriteTable
    {
        public Dictionary<string, float> Borders = new Dictionary<string, float>();
    }
}
