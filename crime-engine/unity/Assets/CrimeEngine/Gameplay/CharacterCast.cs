using CrimeEngine.Characters;
using CrimeEngine.Core.Model;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>The two bodies all people of a case are made of.</summary>
    public sealed class CharacterCast : ScriptableObject
    {
        public CharacterActor male;
        public CharacterActor female;

        /// <summary>Creates a person at a place, dressed as the case describes them.</summary>
        public CharacterActor Create(PersonView person, Transform mark)
        {
            CharacterActor actor = Instantiate(person.Gender == Gender.Male ? male : female, mark.position, mark.rotation);
            actor.name = person.Name;
            actor.Dress(person.Appearance);
            return actor;
        }
    }
}
