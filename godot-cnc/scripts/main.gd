extends Node3D
var plate: MeshInstance3D
var laser: MeshInstance3D
var img: Image
var tex: ImageTexture
var active := false
var progress := 0.0
var speed := 1.0
var count := 0
var demo_queue := 0
var laser_light: OmniLight3D
var status: Label
func _ready() -> void:
 var world := WorldEnvironment.new()
 var env := Environment.new()
 env.background_mode = Environment.BG_COLOR
 env.background_color = Color(0.05,0.06,0.09)
 env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
 env.ambient_light_color = Color.WHITE
 world.environment = env
 add_child(world)
 var light := DirectionalLight3D.new()
 light.rotation_degrees = Vector3(-55,20,0)
 add_child(light)
 var cam := Camera3D.new()
 cam.position = Vector3(0,3.3,4.1)
 add_child(cam)
 cam.look_at(Vector3.ZERO)
 cam.current = true
 var base := MeshInstance3D.new()
 var box := BoxMesh.new()
 box.size = Vector3(2.5,0.12,2.5)
 base.mesh = box
 base.position.y = -0.12
 var metal := StandardMaterial3D.new()
 metal.albedo_color = Color(0.12,0.14,0.16)
 metal.metallic = 0.65
 base.material_override = metal
 add_child(base)
 for x in [-1.2,1.2]:
  var rail := MeshInstance3D.new()
  var railmesh := BoxMesh.new()
  railmesh.size = Vector3(0.08,0.1,2.5)
  rail.mesh = railmesh
  rail.position = Vector3(x,0.07,0)
  rail.material_override = metal
  add_child(rail)
 img = Image.create(256,256,false,Image.FORMAT_RGBA8)
 img.fill(Color(0.71,0.51,0.30))
 tex = ImageTexture.create_from_image(img)
 plate = MeshInstance3D.new()
 var surface := PlaneMesh.new()
 surface.size = Vector2(1.8,1.8)
 plate.mesh = surface
 plate.position.y = 0.005
 var wood := StandardMaterial3D.new()
 wood.albedo_texture = tex
 plate.material_override = wood
 add_child(plate)
 laser = MeshInstance3D.new()
 var tip := CylinderMesh.new()
 tip.top_radius = 0.09
 tip.bottom_radius = 0.03
 tip.height = 0.26
 laser.mesh = tip
 laser.material_override = metal
 add_child(laser)
 laser_light = OmniLight3D.new()
 laser_light.light_color = Color(1.0, 0.12, 0.025)
 laser_light.light_energy = 1.6
 laser_light.omni_range = 0.55
 laser_light.visible = false
 add_child(laser_light)
 var ui := CanvasLayer.new()
 add_child(ui)
 var panel := VBoxContainer.new()
 panel.set_anchors_preset(Control.PRESET_TOP_WIDE)
 ui.add_child(panel)
 status = Label.new()
 status.text = "TikTok CNC · DEMO SIN LIVE"
 status.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
 panel.add_child(status)
 var start := Button.new()
 start.text = "Grabar retrato de prueba"
 start.pressed.connect(_start)
 panel.add_child(start)
 var queue_button := Button.new()
 queue_button.text = "Añadir a cola"
 queue_button.pressed.connect(func(): demo_queue += 1; status.text = "En cola: %d" % demo_queue)
 panel.add_child(queue_button)
 var faster := Button.new()
 faster.text = "Velocidad +"
 faster.pressed.connect(func(): speed = minf(speed + 0.5,5.0))
 panel.add_child(faster)
func _start() -> void:
 if active: return
 if demo_queue > 0: demo_queue -= 1
 img.fill(Color(0.71,0.51,0.30))
 tex.update(img)
 progress = 0.0
 active = true
 laser_light.visible = true
func _process(delta: float) -> void:
 if not active: return
 var old_row := mini(int(progress * 256.0),255)
 progress = minf(progress + delta * 0.045 * speed,1.0)
 var new_row := mini(int(progress * 256.0),255)
 for y in range(old_row,new_row+1):
  for x in range(256):
   var dx := (float(x)-127.5)/128.0
   var dy := (float(y)-127.5)/128.0
   var d := sqrt(dx*dx+dy*dy)
   if d < 0.87:
    var eyes := abs(dy+0.19)<0.055 and (abs(dx-0.3)<0.08 or abs(dx+0.3)<0.08)
    var smile := abs(dy-0.24-0.22*(1.0-dx*dx))<0.045 and abs(dx)<0.52
    var dark := eyes or smile or d>0.83
    img.set_pixel(x,y,Color(0.15,0.08,0.04) if dark else Color(0.55,0.35,0.18))
 tex.update(img)
 var row_fraction := fmod(progress*256.0,1.0)
 laser.position = Vector3(-0.87 + 1.74*(row_fraction if new_row%2==0 else 1.0-row_fraction),0.25,-0.87 + 1.74*float(new_row)/255.0)
 laser_light.position = laser.position + Vector3(0.0,-0.15,0.0)
 status.text = "Grabando %d%% · Grabados %d" % [int(progress*100.0),count]
 if progress >= 1.0:
  active = false
  laser_light.visible = false
  count += 1
  status.text = "Grabado terminado · Total %d · Cola %d" % [count,demo_queue]
  if demo_queue > 0: _start()
