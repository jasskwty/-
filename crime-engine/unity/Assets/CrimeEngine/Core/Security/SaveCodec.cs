using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using Newtonsoft.Json;

namespace CrimeEngine.Core.Security
{
    /// <summary>The whole investigation in one sealed block: the hidden case and the player's progress.</summary>
    internal static class SaveCodec
    {
        /// <summary>Raise this when an older save can no longer be read.</summary>
        public const int Version = 1;

        private static readonly JsonSerializerSettings Settings = new JsonSerializerSettings
        {
            // Lists and sets have default instances. Without this, loading would append to them.
            ObjectCreationHandling = ObjectCreationHandling.Replace,
            NullValueHandling = NullValueHandling.Ignore,
            TypeNameHandling = TypeNameHandling.None
        };

        public static byte[] Write(CaseFile file, InvestigationState state, CaseVault vault)
        {
            var save = new SavedInvestigation { Version = Version, File = file, State = state };
            return vault.Seal(JsonConvert.SerializeObject(save, Formatting.None, Settings));
        }

        public static SavedInvestigation Read(byte[] data, CaseVault vault)
        {
            SavedInvestigation save = JsonConvert.DeserializeObject<SavedInvestigation>(vault.Open(data), Settings);
            if (save == null || save.Version != Version || save.File == null || save.State == null)
            {
                throw new VaultException("The save was written by another version of the game.");
            }

            return save;
        }
    }

    internal sealed class SavedInvestigation
    {
        public int Version { get; set; }

        public CaseFile File { get; set; }

        public InvestigationState State { get; set; }
    }
}
