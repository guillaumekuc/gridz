/*
 * model.js — App state and host communication.
 *
 * Owns: panel variable declarations (f, fov, r, canvas…), all
 *       csInterface.evalScript calls, the init/document-switch sequence,
 *       grid construction triggers, grab mode, perspective match helpers,
 *       and cookie persistence.
 *
 * Depends on: csInterface (global, set by controller.js).
 */

/*------------------------------------------------------------------
DEBUGGING TOOLS
------------------------------------------------------------------*/
//debug vars in controller.js for easy access.
debug = function(string) 
{
	if (debugState==true)
	{
		console.log(string);
	}
	if (alertMode==true)
	{
		alert(string);
	}
}

initDebugMode = function()
{
	if (inspectButton)
	{
		document.querySelector('#inspect').classList.remove('hidden');
	}
	else if (!inspectButton)
	{
		document.querySelector('#inspect').classList.add('hidden');
	}
}

initPersistent = function()
{
	if (persistentState== true)
	{
		var persistentEvent = new CSEvent("com.adobe.PhotoshopPersistent", "APPLICATION");
		persistentEvent.extensionId = "com.guillaumekuc.gridz.panel";
		csInterface.dispatchEvent(persistentEvent);	
	}
}

/*------------------------------------------------------------------
PANEL VARIABLES DECLARATIONS
------------------------------------------------------------------*/
var documentId = undefined;
var inGrabMode = false;

var f={};
	f.x={};
		f.x.px=undefined;
		f.x.unit=document.querySelector('#fx').getAttribute('unit');
	f.y={};
		f.y.px=undefined;
		f.y.unit=document.querySelector('#fy').getAttribute('unit');;
var fov = {};
	fov.deg = undefined;
	fov.rad = undefined;
	fov.axis = 'h';
	fov.unit= document.querySelector('#fov').getAttribute('unit');

var fLength = {};
	fLength.mm = undefined;
	fLength.unit = document.querySelector('#fLength').getAttribute('unit');

var r = {};
	r.x={};
		r.x.deg = undefined;
	    r.x.rad = undefined;
	    r.x.unit = document.querySelector('#rx').getAttribute('unit');
	r.y={};
		r.y.deg = undefined;
	    r.y.rad = undefined;
	    r.y.unit = document.querySelector('#ry').getAttribute('unit');
	r.z={};
		r.z.deg = undefined;
	    r.z.rad = undefined;
	    r.z.unit = document.querySelector('#rz').getAttribute('unit');

var canvas = {};
	canvas.w = 0;
	canvas.h = 0;

// Standard 35mm film frame used for focal-length ↔ FOV conversion
var FILM_FRAME_H_MM = 36;
var FILM_FRAME_W_MM = 24;
var DEFAULT_FOV_DEG = 90;

var filmFrame={};
	filmFrame.h = FILM_FRAME_H_MM;
	filmFrame.w = FILM_FRAME_W_MM;
	filmFrame.k = Math.sqrt(Math.pow(filmFrame.h, 2) + Math.pow(filmFrame.w, 2));

// Film-frame extent matching the FoV axis: 36 mm across (h), 24 mm up (v), diagonal (k).
filmFrameFor = function(axis)
{
	if (axis == 'h') return filmFrame.h;
	if (axis == 'v') return filmFrame.w;
	return filmFrame.k;
}

var vpCycle= 'top';
var vpMatchCycle = 'top';

/*------------------------------------------------------------------
UNITS
------------------------------------------------------------------*/
rad = function(deg) 
{
	return deg * Math.PI /180;
}

deg = function(rad) 
{
	return rad * 180 / Math.PI;
}

setResolution = function()
{
	csInterface.evalScript("setResolution()");
	debug('document resolution set to 72dpi');
}

/*------------------------------------------------------------------
GRID VISIBILITY
------------------------------------------------------------------*/
whenNoGrid = function()
{
	document.querySelectorAll('.whenNoGrid').forEach(item => { 
		item.classList.remove('hidden'); })
	document.querySelectorAll('.whenGrid').forEach(item => {
		item.classList.add('hidden'); 	 })
	document.querySelector('#visibility').classList.remove('active');
	debug('updated panel state');
}

whenGrid = function()
{
	document.querySelectorAll('.whenGrid').forEach(item => {
		item.classList.remove('hidden'); 	 })
	document.querySelectorAll('.whenNoGrid').forEach(item => { 
		item.classList.add('hidden'); })
	debug('updated panel state');
}

hideRevealGrid = function()
{
	if (document.querySelector('#visibility').classList.contains('active'))
	{
		csInterface.evalScript('hideGrid()');
		debug('Gridz pathItem deselected');
	} 
	else
	{
		csInterface.evalScript('revealGrid()');
		debug('Gridz pathItem selected');
	}
}

distantHideRevealGrid = function()
{	
	if (!inGrabMode)
	{
		if (document.querySelector('#visibility').classList.contains('active'))
		{
			document.querySelector('#visibility').classList.remove('active');
		} 
		else
		{
			document.querySelector('#visibility').classList.add('active');
		}

		hideRevealGrid();	
	}
}

/*------------------------------------------------------------------
FOV
------------------------------------------------------------------*/
fovToF = function()
{
	debug('fov to focal length conversion');
	fov.deg = parseInt(document.querySelector('#fov').value) ;
	fov.rad = rad(fov.deg);

	if (fov.deg==0){
		fLength.mm = Infinity;
		document.querySelector('#fLength').value = '∞';
	} else 
	{
		fLength.mm = Math.round(filmFrameFor(fov.axis)/(2 * Math.tan(fov.rad/2)))
		document.querySelector('#fLength').value = fLength.mm + fLength.unit;
	}		
}

fToFov = function()
{
	debug('focal length to fov conversion');
	if (document.querySelector('#fLength').value=='∞')
	{
		fLength.mm = Infinity;
	}
	else {
		fLength.mm = parseInt(document.querySelector('#fLength').value);
	}
	fov.rad = 2 * Math.atan(filmFrameFor(fov.axis) / (2 * fLength.mm));
	fov.deg = Math.round(deg(fov.rad));
	document.querySelector('#fov').value = fov.deg + fov.unit;
}

fovAxisHandler = function(event) 
{
	if (document.querySelector('#fovLock').classList.contains('active'))
	{
		//Fov is the unknown. Canvas Unit is moving parameter.
		//Calculate const radius from canvasUnit before switch.
		var canvasUnit = undefined;
		var radius = {};

		calculateCanvasUnit = function()
		{
			if (fov.axis == 'h'){ 
				canvasUnit = (1/2)* canvas.w;
			} else if (fov.axis == 'v') {
				canvasUnit = (1/2)* canvas.h;
			} else if (fov.axis == 'k')	{	
				canvasUnit = Math.round((1/2)*Math.sqrt(Math.pow(canvas.h,2)+Math.pow(canvas.w,2)));
			}
		}
		calculateCanvasUnit();

		radius.canvasUnit= 1/(Math.tan((1/2)*fov.rad));
		radius.px = radius.canvasUnit * canvasUnit;
		//load new fovAxis and calculate new CanvasUnit. 
		if (document.querySelector('#fovAxis').classList.contains('a')){
		fov.axis='h';
		} else if (document.querySelector('#fovAxis').classList.contains('b')){
			fov.axis='v';
		} else if (document.querySelector('#fovAxis').classList.contains('c')){
			fov.axis='k';
		}
		calculateCanvasUnit();

		fov.rad = 2*Math.atan(canvasUnit/radius.px) || Math.PI/2;
		fov.deg = Math.round(deg(fov.rad));

		//Update panel values
		document.querySelector('#fov').value = fov.deg + fov.unit;
		fovToF();
	}
	else
	{
		update();
	}
}

/*------------------------------------------------------------------
VAR SYNCH
------------------------------------------------------------------*/
storeVars = function()
{
	f.x.px=parseInt(document.querySelector('#fx').value);
	f.y.px=parseInt(document.querySelector('#fy').value);

	fov.deg = parseInt(document.querySelector('#fov').value);
	fov.rad = rad(fov.deg);
	if (document.querySelector('#fovAxis').classList.contains('a')){
		fov.axis='h';
	} else if (document.querySelector('#fovAxis').classList.contains('b')){
		fov.axis='v';
	} else if (document.querySelector('#fovAxis').classList.contains('c')){
		fov.axis='k';
	}
	fLength.mm = parseInt(document.querySelector('#fLength').value);

	r.x.deg = parseInt(document.querySelector('#rx').value);
	r.x.rad = rad(r.x.deg);
	r.y.deg = parseInt(document.querySelector('#ry').value);
	r.y.rad = rad(r.y.deg);
	r.z.deg = parseInt(document.querySelector('#rz').value);
	r.z.rad = rad(r.z.deg);
	
	if (document.querySelector('#rotateVPs').classList.contains('a')){
		vpCycle='top';
	} else if (document.querySelector('#rotateVPs').classList.contains('b')){
		vpCycle='right';
	} else if (document.querySelector('#rotateVPs').classList.contains('c')){
		vpCycle='bottom';
	 }else if (document.querySelector('#rotateVPs').classList.contains('d')){
		vpCycle='left';
	}

	debug('stored panel values into variables');
}

sendVars = function()
{
	var vars = {
		fx:          f.x.px,
		fy:          f.y.px,
		fovDeg:      fov.deg,
		fovRad:      fov.rad,
		fovAxis:     fov.axis,
		fLengthMm:   fLength.mm,
		rxDeg:       r.x.deg,
		rxRad:       r.x.rad,
		ryDeg:       r.y.deg,
		ryRad:       r.y.rad,
		rzDeg:       r.z.deg,
		rzRad:       r.z.rad,
		vpCycle:     vpCycle,
		vpMatchCycle: vpMatchCycle
	};
	csInterface.evalScript('receiveVars(' + JSON.stringify(vars) + ')');

	debug('sent variables to hostScript');
}

syncVars = function()
{
	storeVars();
	sendVars();
}

displayVarArray = function(event)
{
	debug('varArray received');
	csInterface.removeEventListener('varArray', displayVarArray);
	debug('varArray listener removed');
	debug('updating panel values');
	eventArray=event.data.split(',');
	f.x.px = parseInt(eventArray[0]);
	f.y.px = parseInt(eventArray[1]);
	fov.deg = parseInt(eventArray[2]);
	r.x.deg = parseInt(eventArray[3]);
	r.y.deg = parseInt(eventArray[4]);
	r.z.deg = parseInt(eventArray[5]);
	fov.axis = eventArray[6];
	canvas.h= eventArray[7];
	canvas.w= eventArray[8];
	vpCycle= eventArray[9];

	document.querySelector('#fx').value=f.x.px + f.x.unit;
	document.querySelector('#fy').value=f.y.px + f.y.unit;
	document.querySelector('#fov').value=fov.deg + fov.unit;
	fovToF();
	document.querySelector('#rx').value=r.x.deg + r.x.unit;
	document.querySelector('#ry').value=r.y.deg + r.y.unit;
	document.querySelector('#rz').value=r.z.deg + r.z.unit;
	if (vpCycle) document.querySelector('#rotateVPs').classList.remove('a','b','c','d');
	switch (vpCycle)
	{
		case 'top':
			document.querySelector('#rotateVPs').classList.add('a'); break;
		case 'right':
			document.querySelector('#rotateVPs').classList.add('b'); break;
		case 'bottom':
			document.querySelector('#rotateVPs').classList.add('c'); break;
		case 'left' :
			document.querySelector('#rotateVPs').classList.add('d'); break;
	}

	document.querySelector('#perspMatch').classList.add('hidden');
	document.querySelector('#settings').classList.remove('hidden');
	document.querySelector('#perspMatchBtn').classList.remove('active');
	document.querySelector('#settingsBtn').classList.add ('active');
}

/*------------------------------------------------------------------
INIT
------------------------------------------------------------------
  The init sequence is async and event-driven. Full call chain:

  Step 1 — initGridz()
      Called on load and on every documentAfterActivate.
      Asks the host whether a "Gridz" path already exists.
      → fires host event: gridExists

  Step 2 — gridCheckHandler(event)
      Receives gridExists result.
      Simultaneously asks the host for the document ID (to key cookies)
      and waits for cookiesLoaded before deciding what to do next.
      → fires host event: docId  →  Step 3

  Step 3 — loadCookies(event)
      Receives docId, restores lock/axis/visibility state from cookies,
      then fires the DOM event cookiesLoaded.
      → fires DOM event: cookiesLoaded  →  Step 4

  Step 4 — fetchOrDefault(event)   [defined inside gridCheckHandler]
      Branches on whether a grid was found:
        • Grid exists    → fetchFromPath()  →  Step 5a
        • No grid found  → asks host for canvas size  →  Step 5b

  Step 5a — fetchFromPath()
      Reads VP coordinates stored in the path's anchor points and
      reverse-engineers panel values (fov, rotation, focus point).
      → fires host event: varArray  →  displayVarArray() (updates panel UI)

  Step 5b — setDefaultValues(event)
      Receives canvas dimensions, sets default panel values,
      and pushes them to the host via sendVars().
------------------------------------------------------------------*/
initGridz = function (event)
{
	debug('method : initGridz')
	setResolution();
	csInterface.addEventListener('gridExists', gridCheckHandler);  // → Step 2
	debug('waiting for event gridExists');
	csInterface.evalScript("gridCheck()");
	document.querySelectorAll(".vpMatch").forEach(item =>
	{
		item.classList.remove('active');
		perspMatchBtnClicked=false;
		csInterface.evalScript('setTool(storedTool);')
	})
}

// Step 2
gridCheckHandler = function (event)
{
	var thereIsAGrid= event.data;
	debug('gridExists returned : '+event.data);
	csInterface.removeEventListener('gridExists', gridCheckHandler);
	debug('remove gridExists listener');

	// Step 4 — waits for cookiesLoaded (fired by loadCookies after Step 3)
	fetchOrDefault = function(event)
	{
		document.removeEventListener('cookiesLoaded', fetchOrDefault);
		if (thereIsAGrid == true)
		{
			whenGrid();
			debug('method : fetchFromPath');
			fetchFromPath();  // → Step 5a

		} else if (thereIsAGrid==false)
		{
			whenNoGrid();
			debug('method : setDefaultValues');
			csInterface.addEventListener('canvasArray', setDefaultValues);  // → Step 5b
			debug('waiting for event canvasInfo');
			csInterface.evalScript('getCanvas()');
		}
	}

	debug('waiting for docId');
	debug('waiting for cookiesLoaded');
	document.addEventListener('cookiesLoaded', fetchOrDefault);
	csInterface.addEventListener('docId', loadCookies);  // → Step 3
	csInterface.evalScript('setDocId()');
}

// Step 5b
setDefaultValues = function(event)
{
	debug('canvasInfo returned');
	csInterface.removeEventListener('canvasArray', setDefaultValues);
	debug('canvas listener removed');
	debug('setting default values');
	eventArray=event.data.split(',');
	canvas.w = parseInt(eventArray[0]);
	canvas.h = parseInt(eventArray[1]);

	f.x.px=Math.round(canvas.w/2);
	f.y.px=Math.round(canvas.h/2);

	fov.deg = DEFAULT_FOV_DEG;
	fov.rad = rad(fov.deg);
	fov.axis='h';
	document.querySelector('#fovAxis').classList.remove('b','c');
	document.querySelector('#fovAxis').classList.add('a');
	fLength.mm = Math.round(filmFrameFor(fov.axis)/(2 * Math.tan(fov.rad/2)));

	r.x.deg = 0;
	r.x.rad = rad(r.x.deg);
	r.y.deg = 0;
	r.y.rad = rad(r.y.deg);
	r.z.deg = 0;
	r.z.rad = rad(r.z.deg);
	vpCycle='top';
	vpMatchCycle='top';

	document.querySelector('#rotateVPs').classList.remove('b','c','d');
	document.querySelector('#rotateVPs').classList.add('a');
	document.querySelector('#fx').value = f.x.px + f.x.unit;
	document.querySelector('#fy').value = f.y.px + f.y.unit;
	document.querySelector('#fov').value = fov.deg + fov.unit;
	document.querySelector('#fLength').value = fLength.mm + fLength.unit;
	document.querySelector('#rx').value = r.x.deg + r.x.unit;
	document.querySelector('#ry').value = r.y.deg + r.y.unit;
	document.querySelector('#rz').value = r.z.deg + r.z.unit;

	sendVars();
}

// Step 5a
fetchFromPath = function()
{
	if (document.querySelector('#fovAxis').classList.contains('a')){
		fov.axis='h';
	} else if (document.querySelector('#fovAxis').classList.contains('b')){
		fov.axis='v';
	} else if (document.querySelector('#fovAxis').classList.contains('c')){
		fov.axis='k';
	}
	csInterface.evalScript("fov.axis='"+fov.axis+"';");

	csInterface.addEventListener('varArray', displayVarArray);
	debug('waiting for event varArray');
	csInterface.evalScript("fetchFromPath()");
}

/*------------------------------------------------------------------
GRID CONSTRUCTION
------------------------------------------------------------------*/
generate = function()
{
	syncVars();
	debug("call hostScript's construct method");
	csInterface.evalScript("construct()", function()
	{
		debug('Gridz pathItem created');
		csInterface.addEventListener('gridExists', generateGridCheckHandler);
		csInterface.evalScript("gridCheck()");
	});
}

generateGridCheckHandler = function(event)
{
	csInterface.removeEventListener('gridExists', generateGridCheckHandler);
	if (event.data==true)
	{
		whenGrid();
	}
}

del = function()
{
	var okToDelete = confirm('Deleting Gridz pathItem will reset all values to their default','Title?');
	if (okToDelete)
	{
		csInterface.evalScript("deleteGrid()");
		debug('Gridz pathItem deleted')
		whenNoGrid();
		initGridz();
	}
}

delVPs = function()
{
	csInterface.evalScript("deleteVPs()");
	debug('VPs pathItems deleted')
}

var updateInProgress = false;

update = function()
{
	if (updateInProgress) {
		debug('Update already in progress, skipping...');
		return;
	}
	
	updateInProgress = true;
	debug('method : Update called');
	syncVars();
	csInterface.evalScript('update()', function()
	{
		updateInProgress = false;
		debug('Gridz pathItem updated');
	});

	if (document.querySelector('#visibility').classList.contains('active'))
	{
		document.querySelector('#visibility').classList.remove('active');
		debug('updated panel state');
	}
}

print = function()
{
	if (!inGrabMode)
	{
		document.querySelector('.visibility').classList.add('active');
		csInterface.evalScript("printGrid()");
		debug("call hostScript's printGrid method");
		debug('updated panel state');
	}
}

/*------------------------------------------------------------------
PERSPECTIVE MATCH
------------------------------------------------------------------*/
vpMatch= function()
{
	if (document.querySelector('#LVP') && document.querySelector('#LVP').classList.contains('active'))
	{
		debug('lVP pathItem selected');
		csInterface.evalScript('lVPMatch()');
	}
	else if (document.querySelector('#RVP') && document.querySelector('#RVP').classList.contains('active')) 
	{
		debug('rVP pathItem selected');
		csInterface.evalScript('rVPMatch()');
	}
	else if (document.querySelector('#TVP') && document.querySelector('#TVP').classList.contains('active'))
	{
		debug('tVP pathItem selected');
		csInterface.evalScript('tVPMatch()');
	}
	else if (document.querySelector('#BVP') && document.querySelector('#BVP').classList.contains('active'))
	{
		debug('bVP pathItem selected');
		csInterface.evalScript('bVPMatch()');
	}
	else //if none selected
	{
		csInterface.evalScript('deselectVPMatch()');
	}
}

perspMatch = function()
{
	syncVars();
	document.querySelectorAll('.vpMatch').forEach(item =>
		{
			item.classList.remove('active');
		})
	csInterface.addEventListener('varArray', displayVarArray)
	debug('waiting for event varArray');
	debug("called HostScript's perspectiveMatch method")
	csInterface.evalScript('perspectiveMatch()');
	csInterface.evalScript('setTool(storedTool);')
	csInterface.evalScript('storedTool=false;')
	debug('user tool restored');
	whenGrid();
	debug('updated panel state');
}

clearVPMatch = function(item)
{
	if(item.id=='LVPclear')
	{
		csInterface.evalScript('clear("lVP")');
		debug('lVP pathItem cleared');
		document.querySelectorAll('.vpMatch').forEach(item =>
			{
				item.classList.remove('active');
			})
		document.querySelector('#LVP').classList.add('active');
	}
	else if(item.id=='RVPclear')
	{
		csInterface.evalScript('clear("rVP")');
		debug('rVP pathItem cleared');
		document.querySelectorAll('.vpMatch').forEach(item =>
		{
			item.classList.remove('active');
		})
		document.querySelector('#RVP').classList.add('active');
	}
	else if(item.id=='TVPclear')
	{
		csInterface.evalScript('clear("tVP")');
		debug('tVP pathItem cleared');
		document.querySelectorAll('.vpMatch').forEach(item =>
		{
			item.classList.remove('active');
		})
		document.querySelector('#TVP').classList.add('active');
	}
	else if(item.id=='BVPclear')
	{
		csInterface.evalScript('clear("bVP")');
		debug('bVP pathItem cleared');
		document.querySelectorAll('.vpMatch').forEach(item =>
		{
			item.classList.remove('active');
		})
		document.querySelector('#BVP').classList.add('active');
	}
}

/*------------------------------------------------------------------
COOKIES
------------------------------------------------------------------*/
getCookie = function(cname) 
{
 	var name = cname + "=";
  	var decodedCookie = decodeURIComponent(document.cookie);
  	var ca = decodedCookie.split(';');
  	for(var i = 0; i <ca.length; i++) {
    var c = ca[i];
    while (c.charAt(0) == ' ') {
      c = c.substring(1);
    }
    if (c.indexOf(name) == 0) {
      return c.substring(name.length, c.length);
    }
  	}
  	return "";
}

saveCookies = function(event)
{
	function saveLockCookie(lockName)
	{
		if (document.querySelector('#'+lockName).classList.contains('active'))
		{
			document.cookie = documentId+'['+lockName+']=true';
		}else
		{
			document.cookie = documentId+'['+lockName+']=false';
		}
	}

	saveLockCookie('fxLock');
	saveLockCookie('fyLock');
	saveLockCookie('fovLock');
	saveLockCookie('rxLock');
	saveLockCookie('ryLock');
	saveLockCookie('rzLock');

	if (document.querySelector('#fovAxis').classList.contains('a'))
	{
		document.cookie = documentId+'[fovAxis]=a';
	} 
	else if (document.querySelector('#fovAxis').classList.contains('b'))
	{
		document.cookie = documentId+'[fovAxis]=b';
	} 
	else if (document.querySelector('#fovAxis').classList.contains('c'))
	{
		document.cookie = documentId+'[fovAxis]=c';
	}

	if (document.querySelector('#rotateVPs').classList.contains('a')) 
	{
		document.cookie = documentId+'[rotateVPs]=a';
	} 
	else if (document.querySelector('#rotateVPs').classList.contains('b')) 
	{
		document.cookie = documentId+'[rotateVPs]=b';
	} 
	else if (document.querySelector('#rotateVPs').classList.contains('c')) 
	{
		document.cookie = documentId+'[rotateVPs]=c';
	} 
	else if (document.querySelector('#rotateVPs').classList.contains('d'))
	{
		document.cookie = documentId+'[rotateVPs]=d';
	}

	if (document.querySelector('#visibility').classList.contains('active'))
	{
		document.cookie = documentId+'[visibility]=false';
	} else {
		document.cookie = documentId+'[visibility]=true';
	}
	debug('document ' + documentId + ' panel state saved in document.cookie');
}

// Step 3
loadCookies = function(event)
{
	if(event)
	{ 
		csInterface.removeEventListener('docId', loadCookies);
		debug('received docId : '+event.data);
		documentId = event.data;
		debug('docId listener removed');
	}

	matchLockStateToCookie = function(lockName)
	{
		if (getCookie(documentId+'['+lockName+']')=='true')
		{
			document.querySelector('#'+ lockName).classList.add('active');
			lockTarget=document.querySelector('#'+ lockName).getAttribute('target').split(" ");
			lockTarget.forEach(target => 
			{
				document.getElementById(target).disabled=true;
				document.getElementById(target).classList.add('disabled');
			})
		}
		else
		{
			document.querySelector('#'+ lockName).classList.remove('active');
			lockTarget=document.querySelector('#'+ lockName).getAttribute('target').split(" ");
			lockTarget.forEach(target => 
			{
				document.getElementById(target).disabled=false;
				document.getElementById(target).classList.remove('disabled');
			})
		}
	}

	debug('reading activeDocument cookies');
	matchLockStateToCookie('fxLock');
	matchLockStateToCookie('fyLock');
	matchLockStateToCookie('fovLock');
	matchLockStateToCookie('rzLock');
	matchLockStateToCookie('ryLock');
	matchLockStateToCookie('rxLock');
	if (getCookie(documentId+'[fovAxis]')=='a')
	{
		document.querySelector('#fovAxis').classList.remove('b', 'c');
		document.querySelector('#fovAxis').classList.add('a');
	} 
	else if (getCookie(documentId+'[fovAxis]')=='b')
	{
		document.querySelector('#fovAxis').classList.remove('a', 'c');
		document.querySelector('#fovAxis').classList.add('b');
	}
	else if (getCookie(documentId+ '[fovAxis]')=='c')
	{
		document.querySelector('#fovAxis').classList.remove('a', 'b');
		document.querySelector('#fovAxis').classList.add('c');
	}
	
	if (getCookie(documentId+'[rotateVPs]')=='a')
	{
		document.querySelector('#rotateVPs').classList.remove('b', 'c', 'd');
		document.querySelector('#rotateVPs').classList.add('a');
	} 
	else if (getCookie(documentId+'[rotateVPs]')=='b')
	{
		document.querySelector('#rotateVPs').classList.remove('a', 'c', 'd');
		document.querySelector('#rotateVPs').classList.add('b');
	}
	else if (getCookie(documentId+ '[rotateVPs]')=='c')
	{
		document.querySelector('#rotateVPs').classList.remove('a', 'b', 'd');
		document.querySelector('#rotateVPs').classList.add('c');
	}
	else if (getCookie(documentId+ '[rotateVPs]')=='d')
	{
		document.querySelector('#rotateVPs').classList.remove('a', 'b', 'c');
		document.querySelector('#rotateVPs').classList.add('d');
	}

	if (getCookie(documentId+'[visibility]')=='true')
	{
		document.querySelector('#visibility').classList.remove('active');
	} 
	else if (getCookie(documentId + '[visibility]')=='false')
	{

		document.querySelector('#visibility').classList.add('active');
	}

	document.dispatchEvent(new CustomEvent('cookiesLoaded'));
	debug('updated panel state');
}

/*------------------------------------------------------------------
GRAB MODE
------------------------------------------------------------------*/
grab = function()
{
	inGrabMode= true;
	if (document.querySelector('#grabBtn').classList.contains('active'))
	{
		//store state of all lock buttons.
		saveCookies();
		document.querySelectorAll('input').forEach(item =>
		{
			item.disabled=true;
			item.classList.add('disabled');
		})
		document.querySelectorAll('.lock').forEach(item =>
		{
			item.classList.add('active');
			item.disabled=true;
		})
		document.querySelector('#fovAxis').disabled=true;
		document.querySelector('#rotateVPs').disabled=true;
		document.querySelector('#visibility').disabled= true;
		document.querySelector('#print').disabled= true;
		document.querySelector('#delete').disabled = true;
		document.querySelector('#perspMatchBtn').disabled = true;

		//first store current tool
		csInterface.evalScript('getTool()');
		//then store all vanishing points locations
		csInterface.evalScript('grabInit()');
		document.querySelector('#visibility').classList.add('active');
		//then construct path Item with just VP (handles) and select it
		//then set current tool to penTool
		//then user should move a point around.
	} else
	{
		syncVars();
		csInterface.evalScript('calculatePointCoordinates()')
		csInterface.evalScript('setTool("storedTool")');
		csInterface.addEventListener('varArray', displayVarArray);
		debug('waiting for event varArray');
		csInterface.addEventListener('grabExit', exitGrabMode);
		debug('waiting for event grabExit');
		csInterface.evalScript('grab()');
	}
}

exitGrabMode = function(event)
{
	inGrabMode=false;
	csInterface.removeEventListener('grabExit', exitGrabMode);
	if (!event.data)
	{
		document.querySelector('#grabBtn').classList.add('active');
	}
	else if (event.data)
	{
		document.querySelector('#grabBtn').classList.remove('active');
		loadCookies();
		document.querySelectorAll('button').forEach(item =>
		{
			item.disabled=false;
		})
		csInterface.evalScript('revealGrid()');
	}
}

distantGrab = function()
{
	if (document.querySelector('#grabBtn').classList.contains('active'))
	{
		document.querySelector('#grabBtn').classList.remove('active');
	} 
	else
	{
		document.querySelector('#grabBtn').classList.add('active');
	}
	
	grab();
}

/*------------------------------------------------------------------
INSPECT
------------------------------------------------------------------*/
inspect = function(event){};


