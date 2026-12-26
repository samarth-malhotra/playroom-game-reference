using UnityEngine;

// One-button lunar garden. World coordinates use a fixed height, with the
// next roof always in view even on a narrow display.
public sealed class RooftopBounce : MonoBehaviour
{
    [System.Serializable] class Progress { public int best; }
    const int Goal = 8;
    static readonly float[] Gaps = { 126, 164, 140, 180, 132, 172, 151, 185 };
    float charge, flight, distance, scroll, seedTime;
    int count, score, best, version, stored, streak;
    bool holding, jumping, finished, saving, loaded;
    string cloud = "Session only";
    string party = "";
    GUIStyle text;

    void Start()
    {
        Playroom.Connected += Connected;
        Playroom.RoomChanged += Room;
        Playroom.Init();
    }
    void OnDestroy()
    {
        Playroom.Connected -= Connected;
        Playroom.RoomChanged -= Room;
    }
    void Connected(Playroom.Context context)
    {
        Room(context?.room);
        Playroom.Ready();
        if (Playroom.CanSave) Read(2);
    }
    void Room(Playroom.Room room)
    {
        party = room?.members == null ? "" : "   •   Crew " + room.members.Length;
    }
    void Read(int retries)
    {
        saving = true;
        cloud = "Syncing";
        Playroom.Load(1, r => {
            saving = false;
            loaded = false;
            if (!r.ok) { cloud = "Sync unavailable"; return; }
            try {
                stored = r.found ? JsonUtility.FromJson<Progress>(r.data).best : 0;
            } catch (System.Exception) { cloud = "Unreadable save"; return; }
            best = Mathf.Max(best, stored);
            version = r.version;
            loaded = true;
            cloud = "Cloud saves on";
            Save(retries);
        });
    }
    void Save(int retries)
    {
        if (saving || !Playroom.CanSave) return;
        if (!loaded) { Read(retries); return; }
        if (best <= stored) return;
        int sent = best;
        saving = true;
        cloud = "Saving";
        Playroom.Save(1, JsonUtility.ToJson(new Progress { best = sent }), version, r => {
            saving = false;
            if (!r.ok) {
                if (r.code == "conflict" && retries > 0) Read(retries - 1);
                else { loaded = false; cloud = "Sync unavailable"; }
                return;
            }
            version = r.version;
            stored = sent;
            cloud = "Saved";
            Save(2);
        });
    }
    void OnApplicationFocus(bool focused)
    {
        if (!focused) holding = false;
    }
    void Update()
    {
        float dt = Time.deltaTime;
        seedTime += dt;
        if (jumping) {
            flight = Mathf.Min(1, flight + dt / .78f);
            if (flight < 1) return;
            jumping = false;
            float error = Mathf.Abs(distance - Gaps[count]);
            if (error <= 24) {
                streak = error <= 10 ? streak + 1 : 0;
                score += 10 + 5 * streak;
                count++;
                best = Mathf.Max(best, score);
            } else finished = true;
            finished |= count == Goal;
            if (finished) Save(2);
            return;
        }
        scroll = Mathf.MoveTowards(scroll, count, dt * 3);
        if (scroll < count && !finished) return;
        if (Input.GetMouseButtonDown(0) || Input.GetKeyDown(KeyCode.Space)) {
            if (finished) {
                count = score = streak = 0;
                scroll = 0;
                finished = false;
                return;
            }
            holding = true;
            charge = 0;
        }
        if (!holding) return;
        charge += dt;
        if (Input.GetMouseButtonUp(0) || Input.GetKeyUp(KeyCode.Space)) {
            holding = false;
            jumping = true;
            flight = 0;
            distance = Power();
        }
    }
    float Power() => 60 + Mathf.PingPong(charge * 135, 170);
    static void RectFill(float x,float y,float w,float h,Color color)
    {
        GUI.color = color;
        GUI.DrawTexture(new Rect(x,y,w,h),Texture2D.whiteTexture);
        GUI.color = Color.white;
    }
    void Label(float x,float y,float width,string value,int size)
    {
        text.fontSize = size;
        GUI.Label(new Rect(x,y,width,size+12),value,text);
    }
    void OnGUI()
    {
        if (Event.current.type != EventType.Repaint) return;
        if (text == null) {
            text = new GUIStyle(GUI.skin.label);
            text.alignment = TextAnchor.MiddleCenter;
            text.normal.textColor = Color.white;
            text.fontStyle = FontStyle.Bold;
        }
        float scale = Mathf.Min(Screen.height / 400f, Screen.width / 320f);
        GUI.matrix = Matrix4x4.Scale(new Vector3(scale,scale,1));
        float width = Screen.width/scale, height = Screen.height/scale;
        Color night = new Color(.06f,.08f,.22f), teal = new Color(.33f,.98f,.79f), gold = new Color(1,.81f,.29f);
        RectFill(0,0,width,height,night);
        float y0 = (height-400)/2;
        GUI.matrix *= Matrix4x4.Translate(new Vector3(0,y0,0));
        for(int i=0;i<70;i++) RectFill(i*83 % width, 65+i*31%170,2,2,new Color(1,1,1,.55f));
        for(int i=0;i<22;i++) {
            float half = Mathf.Sqrt(121-(i-11)*(i-11))*3;
            RectFill(width*.73f-half,93+i*3,half*2,3,new Color(1,.83f,.63f));
        }
        for(int i=0;i<width/41+1;i++){
            float top = 210+Mathf.Sin(i*7.1f)*25;
            RectFill(i*41,top,39,340-top,new Color(.22f,.21f,.45f));
            for(int j=0;j<4;j++)RectFill(i*41+9,top+10+j*14,6,5,new Color(.9f,.61f,.77f));
        }
        float start = width*.5f-89;
        float cameraX = 0, x = start, astronaut = start;
        for(int i=0;i<Goal;i++)cameraX += Gaps[i]*Mathf.Clamp01(scroll-i);
        x -= cameraX;
        for(int i=0;i<=Goal;i++) {
            if (i==count) astronaut=x;
            RectFill(x-24,276,48,64,new Color(.16f,.15f,.35f));
            RectFill(x-26,270,52,7,i==count+1?gold:teal);
            if(i>0 && i<=count){
                RectFill(x-18,249,3,21,teal);
                RectFill(x-22,242,11,10,gold);
            }
            if(i<Goal)x+=Gaps[i];
        }
        float y = 270;
        if(jumping){ astronaut+=distance*flight; y-=4*flight*(1-flight)*97; }
        else if (holding) RectFill(astronaut+Power()-3,257,6,12,gold);
        RectFill(astronaut-9,y-20,18,16,Color.white);
        RectFill(astronaut-12,y-39,24,22,Color.white);
        RectFill(astronaut-7,y-34,19,11,night);
        RectFill(astronaut+4,y-32,5,4,teal);
        RectFill(astronaut-9,y-5,6,5,Color.white);
        RectFill(astronaut+3,y-5,6,5,Color.white);
        RectFill(astronaut+9,y-17+Mathf.Sin(seedTime*4)*2,8,9,teal);
        Label(0,5,width,"ROOFTOP BOUNCE",21);
        Label(0,35,width,"Gardens "+count+"/"+Goal+"   •   "+score+" pts   •   Best "+best,15);
        Label(0,60,width,cloud+party,12);
        Label(0,345,width,finished?(count==Goal?"All gardens watered!":"Missed the roof!"):"Hold, aim at gold, release",18);
        Label(0,374,width,finished?"Tap or Space to retry":"Tap or hold Space   •   Soft chain ×"+streak,13);
    }
}
