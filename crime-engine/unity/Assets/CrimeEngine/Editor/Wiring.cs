using System;
using System.Collections;
using System.Reflection;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Fills in the private serialized fields of components, as a person would in the inspector. The components stay free
    /// of setters that only a builder needs.
    /// </summary>
    internal static class Wiring
    {
        /// <summary>Copies the properties of an anonymous object to the serialized fields of the same names.</summary>
        /// <param name="target">A component or an asset.</param>
        /// <param name="values">For example <c>new { volume = 0.5f, points = array }</c>. Nested objects and arrays work too.</param>
        /// <exception cref="MissingFieldException">The target has no such serialized field.</exception>
        public static void Set(Object target, object values)
        {
            using (var serialized = new SerializedObject(target))
            {
                foreach (PropertyInfo value in values.GetType().GetProperties())
                {
                    Write(Find(serialized.FindProperty(value.Name), target, value.Name), value.GetValue(values), target, value.Name);
                }

                serialized.ApplyModifiedPropertiesWithoutUndo();
            }

            EditorUtility.SetDirty(target);
        }

        private static SerializedProperty Find(SerializedProperty property, Object target, string path)
        {
            return property ?? throw new MissingFieldException(target.GetType().Name, path);
        }

        private static void Write(SerializedProperty property, object value, Object target, string path)
        {
            if (property.isArray && property.propertyType == SerializedPropertyType.Generic)
            {
                WriteArray(property, (IEnumerable)value, target, path);
                return;
            }

            switch (property.propertyType)
            {
                case SerializedPropertyType.ObjectReference:
                    WriteReference(property, value, target, path);
                    break;
                case SerializedPropertyType.Boolean:
                    property.boolValue = (bool)value;
                    break;
                case SerializedPropertyType.Integer:
                case SerializedPropertyType.LayerMask:
                    property.intValue = Convert.ToInt32(value);
                    break;
                case SerializedPropertyType.Float:
                    property.floatValue = Convert.ToSingle(value);
                    break;
                case SerializedPropertyType.String:
                    property.stringValue = (string)value;
                    break;
                case SerializedPropertyType.Enum:
                    property.intValue = Convert.ToInt32(value);
                    break;
                case SerializedPropertyType.Vector3:
                    property.vector3Value = (Vector3)value;
                    break;
                case SerializedPropertyType.Color:
                    property.colorValue = (Color)value;
                    break;
                case SerializedPropertyType.Generic:
                    foreach (PropertyInfo part in value.GetType().GetProperties())
                    {
                        string partPath = path + "." + part.Name;
                        Write(Find(property.FindPropertyRelative(part.Name), target, partPath), part.GetValue(value), target, partPath);
                    }

                    break;
                default:
                    throw new NotSupportedException(target.GetType().Name + "." + path + " is a " + property.propertyType + ".");
            }
        }

        private static void WriteReference(SerializedProperty property, object value, Object target, string path)
        {
            var reference = value as Object;
            if (value != null && reference == null)
            {
                throw new ArgumentException(target.GetType().Name + "." + path + " got something that is no asset or component.");
            }

            property.objectReferenceValue = reference;
            if (reference != null && property.objectReferenceValue == null)
            {
                throw new ArgumentException(target.GetType().Name + "." + path + " does not take a " + reference.GetType().Name + ".");
            }
        }

        private static void WriteArray(SerializedProperty property, IEnumerable values, Object target, string path)
        {
            property.ClearArray();
            int index = 0;
            foreach (object value in values)
            {
                property.InsertArrayElementAtIndex(index);
                Write(property.GetArrayElementAtIndex(index), value, target, path + "[" + index + "]");
                index++;
            }
        }
    }
}
