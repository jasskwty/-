using UnityEngine;

namespace CrimeEngine.Audio
{
    /// <summary>The echo of the current place, on the ears of the player. Music and interface sounds pass it by.</summary>
    [RequireComponent(typeof(AudioListener))]
    [RequireComponent(typeof(AudioReverbFilter))]
    public sealed class RoomReverb : MonoBehaviour
    {
        private AudioReverbFilter _filter;

        /// <param name="amount">0 is a carpeted flat, 1 an empty hall.</param>
        public void Set(float amount)
        {
            if (_filter == null)
            {
                _filter = GetComponent<AudioReverbFilter>();
                _filter.reverbPreset = AudioReverbPreset.User;
                _filter.dryLevel = 0f;
                _filter.diffusion = 100f;
                _filter.density = 100f;
            }

            _filter.decayTime = Mathf.Lerp(0.3f, 3.4f, amount * amount);
            _filter.decayHFRatio = Mathf.Lerp(0.45f, 0.7f, amount);
            _filter.room = Mathf.Lerp(-2600f, -900f, amount);
            _filter.roomHF = Mathf.Lerp(-1800f, -500f, amount);
            _filter.reflectionsLevel = Mathf.Lerp(-2200f, -700f, amount);
            _filter.reflectionsDelay = Mathf.Lerp(0.004f, 0.04f, amount);
            _filter.reverbLevel = Mathf.Lerp(-1600f, 100f, amount);
            _filter.reverbDelay = Mathf.Lerp(0.008f, 0.05f, amount);
        }
    }
}
