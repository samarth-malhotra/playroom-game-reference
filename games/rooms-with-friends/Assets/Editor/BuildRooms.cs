using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
public static class BuildRooms {
    const string Path = "Assets/Rooms.unity";
    [MenuItem("Playroom/Make the sample scene")]
    public static void MakeScene() {
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        new GameObject("Camera").AddComponent<Camera>();
        new GameObject("Rooms with friends").AddComponent<RoomsWithFriends>();
        EditorSceneManager.SaveScene(scene, Path);
    }
    [MenuItem("Playroom/Build for the web")]
    public static void Export() {
        MakeScene();
        PlayerSettings.productName = "Rooms with friends";
        PlayerSettings.WebGL.template = "PROJECT:Playroom";
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Gzip;
        PlayerSettings.WebGL.dataCaching = false;
        PlayerSettings.WebGL.decompressionFallback = false;
        var report = BuildPipeline.BuildPlayer(new []{Path}, "Web", BuildTarget.WebGL, BuildOptions.None);
        if (report.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded) throw new System.Exception("Web export failed");
    }
}
