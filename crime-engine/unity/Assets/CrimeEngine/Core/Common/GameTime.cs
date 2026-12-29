using System;
using Newtonsoft.Json;

namespace CrimeEngine.Core.Common
{
    /// <summary>
    /// Whole minutes counted from midnight at the start of the crime day. Negative values are earlier days.
    /// </summary>
    [JsonConverter(typeof(GameTimeJsonConverter))]
    public readonly struct GameTime : IComparable<GameTime>, IEquatable<GameTime>
    {
        public const int MinutesPerDay = 24 * 60;

        public GameTime(int minutes)
        {
            Minutes = minutes;
        }

        public int Minutes { get; }

        public int Day => (int)Math.Floor(Minutes / (double)MinutesPerDay);

        public int MinuteOfDay => Minutes - Day * MinutesPerDay;

        public int Hour => MinuteOfDay / 60;

        public int Minute => MinuteOfDay % 60;

        /// <summary>Hour of day as a fraction, used by the lighting rig.</summary>
        public float HourOfDay => MinuteOfDay / 60f;

        public bool IsNight => Hour >= 18 || Hour < 6;

        public static GameTime At(int day, int hour, int minute)
        {
            return new GameTime(day * MinutesPerDay + hour * 60 + minute);
        }

        public GameTime AddMinutes(int minutes)
        {
            return new GameTime(Minutes + minutes);
        }

        public GameTime AddHours(double hours)
        {
            return new GameTime(Minutes + (int)Math.Round(hours * 60));
        }

        public int CompareTo(GameTime other)
        {
            return Minutes.CompareTo(other.Minutes);
        }

        public bool Equals(GameTime other)
        {
            return Minutes == other.Minutes;
        }

        public override bool Equals(object obj)
        {
            return obj is GameTime other && Equals(other);
        }

        public override int GetHashCode()
        {
            return Minutes;
        }

        /// <summary>24-hour clock, for logs and machine-made records.</summary>
        public string ToClock()
        {
            return Hour.ToString("00") + ":" + Minute.ToString("00");
        }

        public override string ToString()
        {
            return "D" + Day + " " + ToClock();
        }

        public static int operator -(GameTime a, GameTime b)
        {
            return a.Minutes - b.Minutes;
        }

        public static bool operator <(GameTime a, GameTime b)
        {
            return a.Minutes < b.Minutes;
        }

        public static bool operator >(GameTime a, GameTime b)
        {
            return a.Minutes > b.Minutes;
        }

        public static bool operator <=(GameTime a, GameTime b)
        {
            return a.Minutes <= b.Minutes;
        }

        public static bool operator >=(GameTime a, GameTime b)
        {
            return a.Minutes >= b.Minutes;
        }

        public static bool operator ==(GameTime a, GameTime b)
        {
            return a.Minutes == b.Minutes;
        }

        public static bool operator !=(GameTime a, GameTime b)
        {
            return a.Minutes != b.Minutes;
        }
    }

    public sealed class GameTimeJsonConverter : JsonConverter
    {
        public override bool CanConvert(Type objectType)
        {
            return objectType == typeof(GameTime) || objectType == typeof(GameTime?);
        }

        public override object ReadJson(JsonReader reader, Type objectType, object existingValue, JsonSerializer serializer)
        {
            if (reader.TokenType == JsonToken.Null)
            {
                return objectType == typeof(GameTime?) ? (object)null : new GameTime(0);
            }

            return new GameTime(Convert.ToInt32(reader.Value));
        }

        public override void WriteJson(JsonWriter writer, object value, JsonSerializer serializer)
        {
            if (value == null)
            {
                writer.WriteNull();
                return;
            }

            writer.WriteValue(((GameTime)value).Minutes);
        }
    }
}
