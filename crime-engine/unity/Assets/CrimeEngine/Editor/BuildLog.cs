using System;
using System.Collections.Generic;
using System.Text;
using UnityEngine;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Collects what went wrong during a build. One damaged file must not stop the rest, so every item is made on its own
    /// and its failure is written down.
    /// </summary>
    internal sealed class BuildLog
    {
        private readonly List<string> _errors = new List<string>();
        private readonly List<string> _warnings = new List<string>();

        public int ErrorCount => _errors.Count;

        public int WarningCount => _warnings.Count;

        public void Error(string message)
        {
            _errors.Add(message);
            Debug.LogError("[Crime Engine] " + message);
        }

        public void Warning(string message)
        {
            _warnings.Add(message);
            Debug.LogWarning("[Crime Engine] " + message);
        }

        /// <summary>Does one piece of work and notes its failure instead of passing it on.</summary>
        public void Try(string item, Action work)
        {
            try
            {
                work();
            }
            catch (OperationCanceledException)
            {
                throw;
            }
            catch (Exception exception)
            {
                Error(item + ": " + exception.Message);
                Debug.LogException(exception);
            }
        }

        public string Summary()
        {
            var text = new StringBuilder();
            text.Append(_errors.Count).Append(" errors, ").Append(_warnings.Count).Append(" warnings");
            foreach (string error in _errors)
            {
                text.Append("\n  error: ").Append(error);
            }

            foreach (string warning in _warnings)
            {
                text.Append("\n  warning: ").Append(warning);
            }

            return text.ToString();
        }
    }
}
