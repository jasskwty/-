using System;
using System.IO;
using Newtonsoft.Json;
using Newtonsoft.Json.Converters;
using Newtonsoft.Json.Linq;
using Newtonsoft.Json.Serialization;
using UnityEngine;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Reads the JSON files that the Blender scripts write next to the models. A key that the builder does not know is an
    /// error, so both sides cannot drift apart unnoticed.
    /// </summary>
    internal static class DescriptionReader
    {
        private static readonly JsonSerializerSettings Settings = new JsonSerializerSettings
        {
            MissingMemberHandling = MissingMemberHandling.Error,
            ContractResolver = new DefaultContractResolver { NamingStrategy = new CamelCaseNamingStrategy() },
            Converters = { new VectorConverter(), new ColorConverter(), new StringEnumConverter() }
        };

        public static T Read<T>(string path)
        {
            try
            {
                return JsonConvert.DeserializeObject<T>(File.ReadAllText(path), Settings);
            }
            catch (JsonException exception)
            {
                throw new InvalidDataException(path + " cannot be read: " + exception.Message, exception);
            }
        }

        /// <summary>Vectors are written as lists of numbers.</summary>
        private sealed class VectorConverter : JsonConverter
        {
            public override bool CanWrite => false;

            public override bool CanConvert(Type type)
            {
                Type value = Nullable.GetUnderlyingType(type) ?? type;
                return value == typeof(Vector3) || value == typeof(Vector2);
            }

            public override object ReadJson(JsonReader reader, Type type, object existing, JsonSerializer serializer)
            {
                Type optional = Nullable.GetUnderlyingType(type);
                if (optional != null && reader.TokenType == JsonToken.Null)
                {
                    return null;
                }

                JArray numbers = JArray.Load(reader);
                int length = (optional ?? type) == typeof(Vector3) ? 3 : 2;
                if (numbers.Count != length)
                {
                    throw new JsonSerializationException("Expected " + length + " numbers at " + reader.Path + ".");
                }

                var first = new Vector2((float)numbers[0], (float)numbers[1]);
                return length == 3 ? (object)new Vector3(first.x, first.y, (float)numbers[2]) : first;
            }

            public override void WriteJson(JsonWriter writer, object value, JsonSerializer serializer)
            {
                throw new NotSupportedException();
            }
        }

        /// <summary>Colours are written as one number, 0xRRGGBB in sRGB.</summary>
        private sealed class ColorConverter : JsonConverter
        {
            public override bool CanWrite => false;

            public override bool CanConvert(Type type)
            {
                return type == typeof(Color) || type == typeof(Color?);
            }

            public override object ReadJson(JsonReader reader, Type type, object existing, JsonSerializer serializer)
            {
                if (reader.TokenType == JsonToken.Null)
                {
                    return null;
                }

                int rgb = Convert.ToInt32(reader.Value);
                return new Color(((rgb >> 16) & 255) / 255f, ((rgb >> 8) & 255) / 255f, (rgb & 255) / 255f);
            }

            public override void WriteJson(JsonWriter writer, object value, JsonSerializer serializer)
            {
                throw new NotSupportedException();
            }
        }
    }
}
