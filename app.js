/* ReuseLab browser-only demo backend. Data is stored in this browser's localStorage. */
(() => {
  const KEY = 'reuselab_demo_v1';
  const seedComponents = [
    {component_id:1,name:'Arduino Uno',category:'Microcontroller',specifications:'ATmega328P development board',source_project:'Previous student project',quantity:5,available_quantity:5,condition_status:'Working'},
    {component_id:2,name:'Ultrasonic Sensor',category:'Sensor',specifications:'HC-SR04 distance sensor',source_project:'Robotics project',quantity:8,available_quantity:8,condition_status:'Good'},
    {component_id:3,name:'LED',category:'Output Device',specifications:'Red 5mm LED',source_project:'Electronics lab',quantity:20,available_quantity:20,condition_status:'Working'},
    {component_id:4,name:'Breadboard',category:'Prototyping',specifications:'400 tie-point breadboard',source_project:'Previous student project',quantity:6,available_quantity:6,condition_status:'Good'}
  ];
  const initial = () => ({users:[{user_id:1,name:'ReuseLab Admin',email:'admin@reuselab.com',password:'admin123',role:'admin'}],components:seedComponents,reservations:[],returns:[],currentUser:null});
  function db(){ let d; try{d=JSON.parse(localStorage.getItem(KEY));}catch{} if(!d||!Array.isArray(d.users)||!Array.isArray(d.components)){d=initial();save(d);} return d; }
  function save(d){localStorage.setItem(KEY,JSON.stringify(d));}
  function response(data,status=200){return Promise.resolve({ok:status<400,status,json:async()=>data});}
  function parseBody(options){const b=options?.body;if(!b)return {};if(b instanceof URLSearchParams)return Object.fromEntries(b.entries());if(typeof b==='string'){try{return JSON.parse(b)}catch{return Object.fromEntries(new URLSearchParams(b).entries())}}return {};}
  function me(d){return {loggedIn:!!d.currentUser,user:d.currentUser};}
  window.fetch = async (url, options={}) => {
    const path=String(url).replace(/^https?:\/\/[^/]+/,'').split('?')[0]; const method=(options.method||'GET').toUpperCase(); const body=parseBody(options); let d=db(), user=d.currentUser;
    if(path==='/api/me') return response(me(d));
    if(path==='/register'&&method==='POST'){
      const name=(body.name||'').trim(),email=(body.email||'').trim().toLowerCase(),password=body.password||'';
      if(!/^[A-Za-z ]+$/.test(name))return response({success:false,message:'Name must contain letters and spaces only.'},400);
      if(!/^\S+@\S+\.\S+$/.test(email))return response({success:false,message:'Enter a valid email address.'},400);
      if(password.length<6)return response({success:false,message:'Password must contain at least 6 characters.'},400);
      if(d.users.some(x=>x.email===email))return response({success:false,message:'Email already registered. Please login.'},409);
      const u={user_id:Math.max(0,...d.users.map(x=>x.user_id))+1,name,email,password,role:'student'};d.users.push(u);d.currentUser={id:u.user_id,name,email,role:'student'};save(d);return response({success:true,message:'Registration successful!'});
    }
    if((path==='/login'||path==='/admin-login')&&method==='POST'){
      const email=(body.email||'').trim().toLowerCase(),password=body.password||'',role=path==='/admin-login'?'admin':'student';
      const u=d.users.find(x=>x.email===email&&x.password===password&&x.role===role);
      if(!u)return response({success:false,message:role==='admin'?'Invalid admin credentials.':'Invalid email or password.'},401);
      d.currentUser={id:u.user_id,name:u.name,email:u.email,role:u.role};save(d);return response({success:true,message:'Login successful.'});
    }
    if(path==='/logout'){d.currentUser=null;save(d);return response({success:true});}
    if(path==='/api/components'&&method==='GET')return response(d.components.map(c=>({...c,booked_quantity:c.quantity-c.available_quantity,availability_status:c.available_quantity>0?'Available':'Fully Booked'})).sort((a,b)=>a.name.localeCompare(b.name)));
    if(path==='/api/components'&&method==='POST'){
      if(!user||user.role!=='admin')return response({success:false,message:'Admin login required.'},403);
      const quantity=Number(body.quantity),name=(body.name||'').trim(),category=(body.category||'').trim();if(!name||!category||!Number.isInteger(quantity)||quantity<1)return response({success:false,message:'Enter name, category and quantity of at least 1.'},400);
      const id=Math.max(0,...d.components.map(x=>x.component_id))+1;d.components.push({component_id:id,name,category,specifications:body.specifications||'',source_project:body.source_project||'',quantity,available_quantity:quantity,condition_status:body.condition_status||'Not Tested'});save(d);return response({success:true,message:'Component added successfully.'});
    }
    if(path==='/api/reservations'&&method==='POST'){
      if(!user||user.role!=='student')return response({success:false,message:'Please login first.'},401);
      const id=Number(body.component_id),qty=Number(body.quantity),borrow=body.borrow_date,due=body.return_date,c=d.components.find(x=>x.component_id===id);
      if(!Number.isInteger(qty)||qty<1||!borrow||!due||due<borrow)return response({success:false,message:'Enter valid quantity and dates.'},400);
      if(!c)return response({success:false,message:'Component not found.'},404);if(c.available_quantity<qty)return response({success:false,message:'Not enough components currently available.'},409);
      const rid=Math.max(0,...d.reservations.map(x=>x.reservation_id))+1;d.reservations.push({reservation_id:rid,student_id:user.id,student_name:user.name,email:user.email,component_id:id,component_name:c.name,category:c.category,quantity:qty,borrow_date:borrow,return_date:due,status:'Pending'});save(d);return response({success:true,message:'Booking request sent to Admin for approval.'});
    }
    if(path==='/api/reservations'&&method==='GET'){if(!user)return response({success:false,message:'Please login first.'},401);return response(d.reservations.filter(x=>x.student_id===user.id).slice().reverse());}
    if(path==='/api/admin/reservations'&&method==='GET'){if(!user||user.role!=='admin')return response({success:false,message:'Admin login required.'},403);return response(d.reservations.slice().reverse());}
    const m=path.match(/^\/api\/admin\/reservations\/(\d+)\/(approve|reject|issue|return)$/);
    if(m&&method==='POST'){
      if(!user||user.role!=='admin')return response({success:false,message:'Admin login required.'},403);
      const b=d.reservations.find(x=>x.reservation_id===Number(m[1])),action=m[2];if(!b)return response({success:false,message:'Booking not found.'},404);
      if(action==='approve'&&b.status==='Pending')b.status='Approved';else if(action==='reject'&&b.status==='Pending')b.status='Rejected';else if(action==='issue'&&b.status==='Approved'){const c=d.components.find(x=>x.component_id===b.component_id);if(!c||c.available_quantity<b.quantity)return response({success:false,message:'Insufficient available stock.'},409);c.available_quantity-=b.quantity;b.status='Issued';}
      else if(action==='return'&&b.status==='Issued'){const c=d.components.find(x=>x.component_id===b.component_id);if(c)c.available_quantity+=b.quantity;b.status='Returned';d.returns.push({reservation_id:b.reservation_id,return_date:new Date().toISOString(),condition_after_return:body.condition_after_return||'Good',notes:body.notes||''});}
      else return response({success:false,message:'This action is not valid for the current booking status.'},400);save(d);return response({success:true,message:'Booking updated successfully.'});
    }
    return response({success:false,message:'Page or operation not found.'},404);
  };
})();
