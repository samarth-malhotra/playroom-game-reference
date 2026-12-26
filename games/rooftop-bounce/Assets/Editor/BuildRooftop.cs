using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
public static class BuildRooftop {
    public static void Export() {
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        new GameObject("Camera").AddComponent<Camera>();
        new GameObject("Rooftop Bounce").AddComponent<RooftopBounce>();
        const string path = "Assets/Rooftop.unity";
        EditorSceneManager.SaveScene(scene,path);
        PlayerSettings.productName = "Rooftop Bounce";
        PlayerSettings.WebGL.template = "PROJECT:Playroom";
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Gzip;
        PlayerSettings.WebGL.dataCaching = false;
        PlayerSettings.WebGL.decompressionFallback = false;
        var report = BuildPipeline.BuildPlayer(new []{path},"Web",BuildTarget.WebGL,BuildOptions.None);
        if(report.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded) throw new System.Exception("Web export failed");
    }
}
