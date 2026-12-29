using System;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>Summons people and opens interviews. Witnesses keep decent hours; people in custody do not get to choose.</summary>
    public sealed class InterrogationRoom
    {
        private const int OpensAt = 8 * 60;
        private const int ClosesAt = 22 * 60;
        private const int MinutesToArrive = 40;
        private const int MinutesFromCell = 5;

        private readonly CaseContext _context;
        private readonly CaseClock _clock;
        private readonly SceneDesk _scene;

        internal InterrogationRoom(CaseContext context, CaseClock clock, SceneDesk scene)
        {
            _context = context;
            _clock = clock;
            _scene = scene;
        }

        /// <summary>The interview in progress, or null.</summary>
        public Interview Current { get; private set; }

        /// <summary>Whether the person would come now, and if not, why.</summary>
        public ActionResult CanMeet(string characterId)
        {
            Character person = _context.File.FindCharacter(characterId) ?? throw new ArgumentException("Unknown person " + characterId + ".");
            MindState mind = _context.MindOf(characterId);
            if (_context.IsClosed)
            {
                return ActionResult.Refused("أُغلق ملف القضية.");
            }

            if (mind.InCustody)
            {
                return ActionResult.Done();
            }

            int wait = MinutesUntilAvailable(characterId);
            if (wait == 0)
            {
                return ActionResult.Done();
            }

            string when = CaseCalendar.Clock(_context.State.Now.AddMinutes(wait));
            return mind.UnavailableUntil > _context.State.Now
                ? ActionResult.Refused($"{person.G("غادر", "غادرت")} {person.Name} المقابلة السابقة {person.G("غاضباً", "غاضبة")}. أقرب موعد {when}.")
                : ActionResult.Refused($"لا يُستدعى الناس ليلاً دون أمر قبض. أقرب موعد {when}.");
        }

        /// <summary>Minutes until the person can be summoned. 0 means now.</summary>
        public int MinutesUntilAvailable(string characterId)
        {
            MindState mind = _context.MindOf(characterId);
            if (mind.InCustody)
            {
                return 0;
            }

            GameTime now = _context.State.Now;
            GameTime moment = mind.UnavailableUntil > now ? mind.UnavailableUntil : now;
            if (moment.MinuteOfDay < OpensAt)
            {
                moment = moment.AddMinutes(OpensAt - moment.MinuteOfDay);
            }
            else if (moment.MinuteOfDay >= ClosesAt)
            {
                moment = moment.AddMinutes(GameTime.MinutesPerDay - moment.MinuteOfDay + OpensAt);
            }

            return moment - now;
        }

        /// <summary>Brings the person in and starts the interview. Time passes while they arrive.</summary>
        public Interview Begin(string characterId)
        {
            _context.RequireOpenCase();
            if (Current != null && !Current.IsOver)
            {
                throw new InvalidOperationException("Another interview is still running.");
            }

            ActionResult allowed = CanMeet(characterId);
            if (!allowed.Success)
            {
                throw new InvalidOperationException(allowed.Message);
            }

            Character person = _context.File.FindCharacter(characterId);
            MindState mind = _context.MindOf(characterId);
            _scene.TravelTo(KnownPlaces.Interrogation);
            _clock.Advance(mind.InCustody ? MinutesFromCell : MinutesToArrive);
            _context.RequireOpenCase();
            if (mind.Interviews > 0)
            {
                // People recover some of their poise between meetings, but not all of it.
                mind.Stress = mind.Stress * 0.6;
                mind.Composure = Math.Min(100, mind.Composure + 12);
                mind.Hostility = mind.Hostility * 0.7;
                mind.SilencesUsed = 0;
            }
            else
            {
                mind.Stress = 12 + 14 * (1 - person.Personality.Composure);
                mind.Trust = 38 + 14 * person.Personality.Warmth;
                mind.Hostility = 10 * person.Personality.Aggression;
                if (mind.InCustody)
                {
                    mind.Stress += 18;
                    mind.Trust -= 10;
                }
            }

            mind.Interviews++;
            _context.Log("مقابلة: " + person.Name + ".");
            Current = new Interview(_context, _clock, person);
            return Current;
        }

        public void End()
        {
            Current?.End();
            Current = null;
        }
    }
}
