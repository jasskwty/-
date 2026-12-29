using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Model;
using Newtonsoft.Json.Linq;

namespace CrimeEngine.Core.Ai
{
    /// <summary>One line of a finished case that a language model may rephrase.</summary>
    internal sealed class NarrativeSlot
    {
        private readonly Action<string> _apply;
        private readonly Character _speaker;

        private NarrativeSlot(string id, string text, Character speaker, Action<string> apply)
        {
            Id = id;
            Text = text;
            _speaker = speaker;
            _apply = apply;
        }

        public string Id { get; }

        public string Text { get; }

        public void Apply(string text)
        {
            _apply(text);
        }

        public JObject ToJson()
        {
            var json = new JObject { ["id"] = Id, ["text"] = Text };
            if (_speaker != null)
            {
                json["speaker"] = $"{_speaker.Name}، {_speaker.Age}، {_speaker.Occupation}، {Temperament(_speaker.Personality)}";
                json["gender"] = _speaker.Gender.ToString();
            }

            return json;
        }

        /// <summary>
        /// Statements only. Reports, records and names stay as generated, because the player compares them word by word.
        /// Nothing marks which of the lines are lies.
        /// </summary>
        public static List<NarrativeSlot> Collect(CaseFile file)
        {
            var slots = new List<NarrativeSlot>();
            foreach (Character person in file.Characters)
            {
                foreach (Statement statement in person.Statements.Where(s => s.Topic != TopicKind.AboutEvidence))
                {
                    slots.Add(new NarrativeSlot(statement.Id, statement.Text, person, text => statement.Text = text));
                }
            }

            return slots;
        }

        public static string Temperament(Personality p)
        {
            var words = new List<string>
            {
                p.Composure > 0.62 ? "متماسك" : p.Composure < 0.42 ? "سريع الارتباك" : "متحفظ",
                p.Aggression > 0.58 ? "حاد الطبع" : p.Warmth > 0.6 ? "ودود" : "رسمي"
            };
            if (p.Expressiveness > 0.72)
            {
                words.Add("كثير التفاصيل");
            }
            else if (p.Expressiveness < 0.5)
            {
                words.Add("قليل الكلام");
            }

            return string.Join("، ", words);
        }
    }
}
