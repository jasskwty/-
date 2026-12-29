using System;
using System.Collections.Generic;
using UnityEngine;

namespace CrimeEngine.Audio
{
    /// <summary>Every short sound of the game. File names start with these names.</summary>
    public enum SoundId
    {
        FootstepWood,
        FootstepTile,
        FootstepConcrete,
        FootstepCarpet,
        FootstepMetal,
        DoorOpen,
        DoorClose,
        DrawerOpen,
        DrawerClose,
        SafeOpen,
        RugLift,
        CameraShutter,
        LampSwitch,
        UvHum,
        MagnifierRaise,
        PowderBrush,
        BagSeal,
        PickUp,
        PutDown,
        PaperTurn,
        PinStick,
        ThreadPull,
        PhoneRing,
        PhoneBuzz,
        ClockTick,
        ChairCreak,
        HeartBeat,
        BreathIn,
        TableHit,
        StampApprove,
        StampReject,
        GavelHit,
        UiHover,
        UiClick,
        UiOpen,
        UiClose,
        UiError,
        ClueFound,
        Contradiction,
        Notification
    }

    /// <summary>Sounds that never stop while they can be heard.</summary>
    public enum LoopId
    {
        RainWindow,
        RainRoof,
        NeonHum,
        RoomTone,
        AirConditioning,
        CityNight,
        ServerHum,
        FridgeHum,
        LabEquipment,
        OfficeMurmur
    }

    /// <summary>Layers of the score. All of them have the same length and tempo.</summary>
    public enum MusicStem
    {
        Pad,
        Piano,
        Bass,
        Pulse,
        Strings,
        Drums,
        Choir
    }

    /// <summary>All clips of the game, filled in by the project builder from the file names.</summary>
    public sealed class AudioLibrary : ScriptableObject
    {
        [Serializable]
        public struct SoundEntry
        {
            public SoundId Id;
            public AudioClip[] Variants;
        }

        [Serializable]
        public struct LoopEntry
        {
            public LoopId Id;
            public AudioClip Clip;
        }

        [Serializable]
        public struct StemEntry
        {
            public MusicStem Stem;
            public AudioClip Clip;
        }

        public SoundEntry[] sounds = Array.Empty<SoundEntry>();
        public LoopEntry[] loops = Array.Empty<LoopEntry>();
        public StemEntry[] stems = Array.Empty<StemEntry>();

        private Dictionary<SoundId, AudioClip[]> _sounds;
        private Dictionary<SoundId, int> _last;

        /// <summary>A variant of the sound, never the same one twice in a row. Null when the project has none.</summary>
        public AudioClip Pick(SoundId id)
        {
            if (_sounds == null)
            {
                _sounds = new Dictionary<SoundId, AudioClip[]>();
                _last = new Dictionary<SoundId, int>();
                foreach (SoundEntry entry in sounds)
                {
                    _sounds[entry.Id] = entry.Variants;
                }
            }

            if (!_sounds.TryGetValue(id, out AudioClip[] variants) || variants.Length == 0)
            {
                return null;
            }

            int index = UnityEngine.Random.Range(0, variants.Length);
            if (variants.Length > 1 && _last.TryGetValue(id, out int previous) && previous == index)
            {
                index = (index + 1) % variants.Length;
            }

            _last[id] = index;
            return variants[index];
        }

        public AudioClip Find(LoopId id)
        {
            return Array.Find(loops, entry => entry.Id == id).Clip;
        }

        public AudioClip Find(MusicStem stem)
        {
            return Array.Find(stems, entry => entry.Stem == stem).Clip;
        }
    }
}
