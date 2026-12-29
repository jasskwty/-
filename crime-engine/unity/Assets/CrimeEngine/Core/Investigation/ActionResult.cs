namespace CrimeEngine.Core.Investigation
{
    /// <summary>Outcome of something the player tried. A refusal always carries a line that can be shown as is.</summary>
    public readonly struct ActionResult
    {
        private ActionResult(bool success, string message)
        {
            Success = success;
            Message = message;
        }

        public bool Success { get; }

        public string Message { get; }

        public static ActionResult Done(string message = null)
        {
            return new ActionResult(true, message);
        }

        public static ActionResult Refused(string reason)
        {
            return new ActionResult(false, reason);
        }
    }
}
