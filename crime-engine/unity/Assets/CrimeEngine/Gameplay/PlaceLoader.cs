using System;
using System.Threading;
using System.Threading.Tasks;
using CrimeEngine.Core.Model;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace CrimeEngine.Gameplay
{
    /// <summary>Exchanges environment scenes behind the running game. One is open at a time.</summary>
    public sealed class PlaceLoader : MonoBehaviour
    {
        public Place Current { get; private set; }

        /// <summary>Loads the scene of an environment and returns its place.</summary>
        public async Task<Place> OpenAsync(EnvironmentKind environment, CancellationToken token)
        {
            string sceneName = environment.ToString();
            if (Current != null)
            {
                Scene old = Current.gameObject.scene;
                Current = null;
                await SceneManager.UnloadSceneAsync(old);
                await Resources.UnloadUnusedAssets();
            }

            token.ThrowIfCancellationRequested();
            await SceneManager.LoadSceneAsync(sceneName, LoadSceneMode.Additive);
            token.ThrowIfCancellationRequested();
            Scene scene = SceneManager.GetSceneByName(sceneName);
            SceneManager.SetActiveScene(scene);
            Current = FindPlace(scene);
            return Current;
        }

        private static Place FindPlace(Scene scene)
        {
            foreach (GameObject root in scene.GetRootGameObjects())
            {
                Place place = root.GetComponentInChildren<Place>();
                if (place != null)
                {
                    return place;
                }
            }

            throw new InvalidOperationException("The scene " + scene.name + " has no place component. Run the project builder again.");
        }
    }
}
