using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>A desk, a door or a wall that opens one of the screens.</summary>
    public sealed class Workstation : Interactable
    {
        [SerializeField] private ScreenKind screen = ScreenKind.Map;
        [SerializeField] private string prompt = "الخروج";
        [SerializeField, Tooltip("Where the hand goes. Empty uses this object.")] private Transform handle;

        public ScreenKind Screen => screen;

        public override string Prompt => prompt;

        public override Vector3 HandPoint => handle != null ? handle.position : transform.position;

        public override void Use(Game game)
        {
            game.OpenScreen(screen);
        }
    }
}
