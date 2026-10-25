extends Node3D
const MODEL_PATH := "res://assets/laser_engraver.glb"
const SIZE := 256
const PIXELS := SIZE * SIZE
var machine: Node3D
var head: MeshInstance3D
var bed: MeshInstance3D
var laser_light: OmniLight3D
var gantry: MeshInstance3D
var donor_label: Label3D
var image: Image
var texture: ImageTexture
var source: Image
var queue: Array[Image] = []
var names: Array[String] = []
var current_name := ""
var scan := 0
var working := false
var finished := 0
var speed := 1.0
var status: Label

func _ready() -> void:
 var world := WorldEnvironment.new()
 var env := Environment.new()
 env.background_mode = Environment.BG_COLOR
 env.background_color = Color(0.05,0.06,0.08)
 env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
 env.ambient_light_color = Color.WHITE
 world.environment = env
 add_child(world)
 var light := DirectionalLight3D.new()
 light.rotation_degrees = Vector3(-55,20,0)
 add_child(light)
 var camera := Camera3D.new()
 camera.position = Vector3(0,3.1,3.4)
 add_child(camera)
 camera.look_at(Vector3(0,0.15,0))
 camera.current = true
 if ResourceLoader.exists(MODEL_PATH):
  var model := load(MODEL_PATH) as PackedScene
  if model != null:
   machine = model.instantiate()
   machine.scale = Vector3.ONE * 0.55
   machine.position = Vector3(2.763,-0.12,-2.124)
   add_child(machine)
 if machine == null:
  machine = Node3D.new()
  add_child(machine)
  var frame := MeshInstance3D.new()
  var frame_mesh := BoxMesh.new()
  frame_mesh.size = Vector3(1.9,0.10,2.0)
  frame.mesh = frame_mesh
  frame.position.y = -0.05
  machine.add_child(frame)
 bed = MeshInstance3D.new()
 var plane := PlaneMesh.new()
 plane.size = Vector2(1.45,1.55)
 bed.mesh = plane
 bed.position.y = 0.07
 add_child(bed)
 image = Image.create(SIZE,SIZE,false,Image.FORMAT_RGBA8)
 image.fill(Color(0.74,0.54,0.32))
 texture = ImageTexture.create_from_image(image)
 var wood := StandardMaterial3D.new()
 wood.albedo_texture = texture
 bed.material_override = wood
 head = MeshInstance3D.new()
 var tip := CylinderMesh.new()
 tip.top_radius = 0.065
 tip.bottom_radius = 0.025
 tip.height = 0.22
 head.mesh = tip
 head.position.y = 0.29
 add_child(head)
 gantry = MeshInstance3D.new()
 var bar := BoxMesh.new()
 bar.size = Vector3(1.7,0.07,0.08)
 gantry.mesh = bar
 gantry.position = Vector3(0,0.38,-0.76)
 add_child(gantry)
 donor_label = Label3D.new()
 donor_label.text = "RETRATO DEMO"
 donor_label.font_size = 40
 donor_label.pixel_size = 0.004
 donor_label.position = Vector3(0,0.08,0.95)
 donor_label.rotation_degrees.x = -90
 add_child(donor_label)
 laser_light = OmniLight3D.new()
 laser_light.light_color = Color(1.0,0.16,0.025)
 laser_light.light_energy = 1.6
 laser_light.omni_range = 0.5
 laser_light.visible = false
 add_child(laser_light)
 var layer := CanvasLayer.new()
 add_child(layer)
 var panel := VBoxContainer.new()
 panel.set_anchors_preset(Control.PRESET_TOP_WIDE)
 layer.add_child(panel)
 status = Label.new()
 status.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
 status.text = "CNC LÁSER · DEMOSTRACIÓN LOCAL"
 panel.add_child(status)
 var buttons := HBoxContainer.new()
 panel.add_child(buttons)
 var add_button := Button.new()
 add_button.text = "Añadir retrato"
 add_button.pressed.connect(_add_demo)
 buttons.add_child(add_button)
 var start_button := Button.new()
 start_button.text = "Iniciar"
 start_button.pressed.connect(_start)
 buttons.add_child(start_button)
 var speed_button := Button.new()
 speed_button.text = "Velocidad +"
 speed_button.pressed.connect(func(): speed = minf(speed+0.5,5.0))
 buttons.add_child(speed_button)
 _add_demo()

func _add_demo() -> void:
 var portrait := Image.create(SIZE,SIZE,false,Image.FORMAT_RGBA8)
 portrait.fill(Color(0.91,0.79,0.62))
 for y in range(SIZE):
  for x in range(SIZE):
   var dx := (float(x)-127.5)/128.0
   var dy := (float(y)-127.5)/128.0
   var radius := sqrt(dx*dx+dy*dy)
   if radius < 0.86:
    var eye := abs(dy+0.18)<0.065 and (abs(dx-0.28)<0.08 or abs(dx+0.28)<0.08)
    var mouth := abs(dy-0.25-0.23*(1.0-dx*dx))<0.04 and abs(dx)<0.5
    portrait.set_pixel(x,y,Color(0.14,0.09,0.05) if eye or mouth else Color(0.7,0.5,0.3))
 queue.append(portrait)
 names.append("Donador demo %d" % (finished + queue.size() + int(working)))
 status.text = "En cola: %d" % queue.size()

func _start() -> void:
 if working or queue.is_empty(): return
 source = queue.pop_front()
 current_name = names.pop_front()
 donor_label.text = current_name
 image.fill(Color(0.74,0.54,0.32))
 texture.update(image)
 scan = 0
 working = true
 laser_light.visible = true

func _process(delta: float) -> void:
 if not working: return
 var end := mini(PIXELS,scan + maxi(1,int(delta*3500.0*speed)))
 for i in range(scan,end):
  var y: int = i / SIZE
  var col: int = i % SIZE
  var x: int = col if y%2==0 else SIZE-1-col
  var dx := (float(x)-127.5)/128.0
  var dy := (float(y)-127.5)/128.0
  if dx*dx+dy*dy < 0.74:
   var pixel := source.get_pixel(x,y)
   var value := (pixel.r+pixel.g+pixel.b)/3.0
   image.set_pixel(x,y,Color(0.14+0.48*value,0.08+0.40*value,0.04+0.28*value))
 scan = end
 texture.update(image)
 var pos := mini(scan,PIXELS-1)
 var row: int = pos / SIZE
 var col: int = pos % SIZE
 var x: int = col if row%2==0 else SIZE-1-col
 head.position = Vector3(-0.71+1.42*float(x)/255.0,0.29,-0.76+1.52*float(row)/255.0)
 gantry.position.z = head.position.z
 laser_light.position = head.position + Vector3(0,-0.14,0)
 status.text = "%s · %d%% · Cola %d" % [current_name,int(float(scan)*100.0/PIXELS),queue.size()]
 if scan >= PIXELS:
  working = false
  laser_light.visible = false
  finished += 1
  status.text = "Terminado: %s · Total %d" % [current_name,finished]
  if not queue.is_empty(): _start()
