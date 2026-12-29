using UnityEngine;

namespace CrimeEngine.Rendering
{
    /// <summary>Everything that defines one frame of the view.</summary>
    public struct CameraPose
    {
        public Vector3 Position;
        public Quaternion Rotation;
        public float FieldOfView;

        /// <summary>Distance to what should be sharp, in metres.</summary>
        public float FocusDistance;

        /// <summary>0 keeps everything sharp, 1 blurs strongly around the focus.</summary>
        public float Blur;

        public static CameraPose Blend(in CameraPose from, in CameraPose to, float t)
        {
            return new CameraPose
            {
                Position = Vector3.Lerp(from.Position, to.Position, t),
                Rotation = Quaternion.Slerp(from.Rotation, to.Rotation, t),
                FieldOfView = Mathf.Lerp(from.FieldOfView, to.FieldOfView, t),
                FocusDistance = Mathf.Lerp(from.FocusDistance, to.FocusDistance, t),
                Blur = Mathf.Lerp(from.Blur, to.Blur, t)
            };
        }
    }

    /// <summary>Something the camera can follow: the player, an inspected item, an interview.</summary>
    public interface ICameraSubject
    {
        CameraPose Evaluate(float deltaTime);
    }
}
