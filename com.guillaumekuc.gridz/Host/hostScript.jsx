app.activeDocument.resizeImage(null,null,72,ResampleMethod.NONE);

/* ----------------------------------------------------------------
VARIABLES
------------------------------------------------------------------*/

//NAMING VARIABLES
	var pathName= "Gridz";
	var grabPathName= 'grab ['+ pathName +']';
	var lVPPathName = 'lVP [' + pathName +']';
	var rVPPathName = 'rVP [' + pathName +']';
	var tVPPathName = 'tVP [' + pathName +']';
	var bVPPathName = 'bVP [' + pathName +']';

//PANEL VARIABLES
	var f={};
		f.x={};
			f.x.px = undefined;
		f.y={};
			f.y.px = undefined;
	var fov = {};
		fov.deg = undefined ;
		fov.rad = undefined;
		fov.axis = undefined;
	var fLength = {};
		fLength.mm = undefined;
	var r = {};
		r.x = {};
			r.x.deg = undefined;
		    r.x.rad = undefined;
		r.y = {};
			r.y.deg = undefined;
		    r.y.rad = undefined;
		r.z = {};
			r.z.deg = undefined;
		    r.z.rad = undefined;
	var vpCycle= undefined;
	var vpMatchCycle= undefined;

//ADDITIONNAL VARIABLES
	var maxNumberOfRays = 72;

	var storedTool = false;

	var canvas = {};
		canvas.h = undefined;
		canvas.w = undefined;
	var radius = {};
		radius.canvasUnit = undefined;
		radius.px = undefined;

	var canvasUnit = undefined;
	var radiusUnit = undefined;

	var lVP = {};
		lVP.x={};
			lVP.x.px= undefined;
		lVP.y={};
			lVP.y.px= undefined;
		lVP.d={};
			lVP.d.radiusUnit= undefined;
	var tVP = {};
		tVP.x = {};
			tVP.x.px= undefined;
		tVP.y = {};
			tVP.y.px= undefined;
		tVP.d={};
			tVP.d.radiusUnit= undefined;
	var rVP = {};
		rVP.x = {};
			rVP.x.px = undefined;
		rVP.y = {};
			rVP.y.px = undefined;
		rVP.d={};
			rVP.d.radiusUnit= undefined;
	var bVP = {};
		bVP.x = {};
			bVP.x.px = undefined;
		bVP.y = {};
			bVP.y.px = undefined;
		bVP.d = {};
			bVP.d.radiusUnit = undefined;

//CALCULATION VARIABLES
	var l$VP = {};
		l$VP.x = {};
			l$VP.x.px= undefined;
		l$VP.y = {};
			l$VP.y.px= undefined;
		l$VP.d = {};
			l$VP.d.px= undefined;
	var r$VP = {};
		r$VP.x = {};
			r$VP.x.px = undefined;
		r$VP.y = {};
			r$VP.y.px = undefined;
		r$VP.d = {};
			r$VP.d.px = undefined;
	var t$VP = {};
		t$VP.x = {};
			t$VP.x.px = undefined;
		t$VP.y = {};
			t$VP.y.px = undefined;
		t$VP.d = {};
			t$VP.d.px = undefined;
	var b$VP = {};
		b$VP.x = {};
			b$VP.x.px = undefined;
		b$VP.y = {};
			b$VP.y.px = undefined;
		b$VP.d = {};
			b$VP.d.px = undefined;

	var r$ = {};
		r$.x = {};
			r$.x.rad = undefined;
			r$.x.deg = undefined;
		r$.y = {};
			r$.y.rad = undefined;
			r$.y.deg = undefined;
		r$.z = {};
			r$.z.rad = undefined;
			r$.z.deg = undefined;

	var focusPointInfo = undefined;
	var leftPointInfo = undefined;
	var topPointInfo = undefined;
	var rightPointInfo = undefined;
	var bottomPointInfo = undefined;

	var bezierRatio = 0.552284749831;

	// Variables for circle creation. Currently not in use.
	/*
		var lCirclePoint = {};
		var lLeftBezierPoint = {};
		var lRightBezierPoint = {};

		var tCirclePoint = {};
		var tLeftBezierPoint = {};
		var tRightBezierPoint = {};

		var rCirclePoint={};
		var rLeftBezierPoint={};
		var rRightBezierPoint={};

		var bCirclePoint={};
		var bLeftBezierPoint={};
		var bRightBezierPoint={};
	*/

//CSXSEVENTS DEFINITIONS
	if (ExternalObject.PlugPlugExternalObject == undefined) 
	{
		ExternalObject.PlugPlugExternalObject = new ExternalObject("lib:PlugPlugExternalObject");
	}

	var sendGridExists = new CSXSEvent();
	sendGridExists.type = 'gridExists';

	var sendCanvas = new CSXSEvent();
	sendCanvas.type = 'canvasArray';

	var sendVarArray = new CSXSEvent();
	sendVarArray.type = 'varArray';

	var sendDocId = new CSXSEvent();
	sendDocId.type = 'docId';

	var sendGrabExit = new CSXSEvent();
	sendGrabExit.type = 'grabExit';

/* ----------------------------------------------------------------
FUNCTIONS
------------------------------------------------------------------*/

//TOOL MANAGEMENT
	function getTool()
	{  
	    var ref = new ActionReference();   
	    ref.putEnumerated( charIDToTypeID("capp"), charIDToTypeID("Ordn"), charIDToTypeID("Trgt") );   
	    var cTool = typeIDToStringID(executeActionGet(ref).getEnumerationType(stringIDToTypeID('tool')));  
	    return cTool;  
	}

	function setTool(tool) 
	{
		//penTool
		// see list of available tools :
		//https://stackoverflow.com/questions/29109677/photoshop-javascript-how-to-get-set-current-tool
	    if (tool)
	    {
		    var toolDesc = new ActionDescriptor();
		    var toolStringRef = new ActionReference();
		    toolStringRef.putClass( app.stringIDToTypeID(tool) );
		    toolDesc.putReference( app.charIDToTypeID('null'), toolStringRef );
		    executeAction( app.charIDToTypeID('slct'), toolDesc, DialogModes.NO );
	    }
	}

//UTILITIES
	function setResolution()
	{
		if (app.activeDocument.resolution !== 72)
		{
			app.activeDocument.resizeImage(null,null,72,ResampleMethod.NONE);
		}
	}

	function deleteGrid()
	{
		app.activeDocument.pathItems.getByName(pathName).remove();
	}

	function deleteVPs()
	{
		try { app.activeDocument.pathItems.getByName(lVPPathName).remove(); } catch(e) {}
		try { app.activeDocument.pathItems.getByName(tVPPathName).remove(); } catch(e) {}
		try { app.activeDocument.pathItems.getByName(rVPPathName).remove(); } catch(e) {}
		try { app.activeDocument.pathItems.getByName(bVPPathName).remove(); } catch(e) {}
	}

	function printGrid()
	{
		app.activeDocument.pathItems.getByName(pathName).select();

	    //create a shape object in the layerstack at low opacity.
	    pathToShape(0.5);
	    app.activeDocument.activeLayer.opacity = 30;

	    // increment the layer naming to prevent doubles in the layerstack.

	    //Try one by one, with safety limit to prevent infinite loop
	    var maxIterations = 10000; // Safety limit to prevent infinite loop
	    for (var i = 0 ; i < maxIterations ; i++)
	    {
	    	var layerNameRegEx = new RegExp("("+ pathName + ")( )"+i+"( ).*");
	    	var layerFound = false;
	    	for (var j = app.activeDocument.layers.length-1  ; j >= 0  ; j--)
	    	{
		    	if (layerNameRegEx.test(app.activeDocument.layers[j].name))
		    	{
		    		layerFound = true;
		    		break;
		    	} else
		    	{
		    		layerFound = false;
		    		continue;
		    	}
	    	}
	    	if (layerFound) {continue;}
	    	else 
	    	{
	    		var layerName = pathName + ' ' + i +' ['+Math.round(r.x.deg) + ',' + Math.round(r.y.deg) + ',' + Math.round(r.z.deg) +']';
				app.activeDocument.activeLayer.name = layerName; 
	    		break;
	    	}
	    }
		//hide the grid
	    app.activeDocument.pathItems.getByName(pathName).deselect();
	}

	function hideGrid()
	{
		app.activeDocument.pathItems.getByName(pathName).deselect();
	}

	function revealGrid()
	{	
	    app.activeDocument.pathItems.getByName(pathName).select();
	}

	function pathToShape(strokeLineWidth)
	{
		// Some Action Descriptor fun..

		var colorObjectDesc = new ActionDescriptor(); 
	    var colorDesc = new ActionDescriptor(); 

	    colorDesc.putDouble(charIDToTypeID("Rd  "), 0);
	    colorDesc.putDouble(charIDToTypeID("Grn "), 0);
	    colorDesc.putDouble(charIDToTypeID("Bl  "), 0);
	    colorObjectDesc.putObject(charIDToTypeID("Clr "), charIDToTypeID("RGBC"), colorDesc); 

		var pathRef = new ActionReference();
		var shapeLayerDesc = new ActionDescriptor(); 
	    var fillDesc = new ActionDescriptor(); 

	    pathRef.putClass(stringIDToTypeID("contentLayer")); 

	    fillDesc.putObject(charIDToTypeID("Type"), stringIDToTypeID("solidColorLayer"), colorObjectDesc); 
	    shapeLayerDesc.putReference(charIDToTypeID("null"), pathRef); 
	    shapeLayerDesc.putObject(charIDToTypeID("Usng"), stringIDToTypeID("contentLayer"), fillDesc); 

	    executeAction(charIDToTypeID("Mk  "), shapeLayerDesc, DialogModes.NO);

	    var shapeRef = new ActionReference();
		var changeShapeStyleDesc = new ActionDescriptor();
		var shapeStyleDesc = new ActionDescriptor();
		var strokeStyleDesc = new ActionDescriptor();

		shapeRef.putEnumerated( stringIDToTypeID( "contentLayer" ), charIDToTypeID( "Ordn" ), charIDToTypeID( "Trgt" ) );

		strokeStyleDesc.putEnumerated( stringIDToTypeID( "strokeStyleLineAlignment" ), stringIDToTypeID( "strokeStyleLineAlignment" ), stringIDToTypeID( "strokeStyleAlignCenter" ) );
		strokeStyleDesc.putObject( stringIDToTypeID( "strokeStyleContent" ), stringIDToTypeID( "solidColorLayer" ), colorObjectDesc );
		strokeStyleDesc.putInteger( stringIDToTypeID( "strokeStyleVersion" ), 2 );
		strokeStyleDesc.putBoolean( stringIDToTypeID( "fillEnabled" ), false );
		strokeStyleDesc.putBoolean( stringIDToTypeID( "strokeEnabled" ), true );
		strokeStyleDesc.putUnitDouble( stringIDToTypeID( "strokeStyleLineWidth" ), charIDToTypeID( "#Pxl" ), strokeLineWidth);

		shapeStyleDesc.putObject( stringIDToTypeID( "strokeStyle" ), stringIDToTypeID( "strokeStyle" ), strokeStyleDesc );
		
		changeShapeStyleDesc.putReference( charIDToTypeID( "null" ), shapeRef );
		changeShapeStyleDesc.putObject( charIDToTypeID( "T   " ), stringIDToTypeID( "shapeStyle" ), shapeStyleDesc );
		
		executeAction( charIDToTypeID( "setd" ), changeShapeStyleDesc, DialogModes.NO );
	}

//VARS SYNCH
	function receiveVars(vars)
	{
		f.x.px       = vars.fx;
		f.y.px       = vars.fy;
		fov.deg      = vars.fovDeg;
		fov.rad      = vars.fovRad;
		fov.axis     = vars.fovAxis;
		fLength.mm   = vars.fLengthMm;
		r.x.deg      = vars.rxDeg;
		r.x.rad      = vars.rxRad;
		r.y.deg      = vars.ryDeg;
		r.y.rad      = vars.ryRad;
		r.z.deg      = vars.rzDeg;
		r.z.rad      = vars.rzRad;
		vpCycle      = vars.vpCycle;
		vpMatchCycle = vars.vpMatchCycle;
	}

	function setDocId()
	{
		sendDocId.data = app.activeDocument.id;
		sendDocId.dispatch();
	}

	function gridCheck()
	{
		try 
		{
			var nameHolder=app.activeDocument.pathItems.getByName(pathName).name;
			sendGridExists.data = true;
		}
		catch (e)
		{
			sendGridExists.data = false;
		}
		sendGridExists.dispatch();
	}

	function getCanvas()
	{
		if (app.documents.length == 0)
		{
			canvas.h = 0;
			canvas.w = 0;
		} else 
		{
			canvas.h = parseInt(app.activeDocument.height);
			canvas.w = parseInt(app.activeDocument.width);
		}

		sendCanvas.data = [canvas.w, canvas.h];
		sendCanvas.dispatch();
	}

	function fetchFromPath() 
	{
		//Get point infos from existing pathItem in document.
		focusPointInfo = app.activeDocument.pathItems.getByName(pathName).subPathItems[0].pathPoints[0].anchor;
		leftPointInfo = app.activeDocument.pathItems.getByName(pathName).subPathItems[1].pathPoints[0].anchor;
		topPointInfo = app.activeDocument.pathItems.getByName(pathName).subPathItems[2].pathPoints[0].anchor;
		rightPointInfo = app.activeDocument.pathItems.getByName(pathName).subPathItems[3].pathPoints[0].anchor;
		bottomPointInfo = app.activeDocument.pathItems.getByName(pathName).subPathItems[4].pathPoints[0].anchor;
		
		//Update point coordinates according to existing pathItem.
		f.x.px = focusPointInfo[0];
		f.y.px = focusPointInfo[1];
		lVP.x.px = leftPointInfo[0];
		lVP.y.px = leftPointInfo[1];
		rVP.x.px = rightPointInfo[0];
		rVP.y.px = rightPointInfo[1];
		tVP.x.px = topPointInfo[0];
		tVP.y.px = topPointInfo[1];
		bVP.x.px = bottomPointInfo[0];
		bVP.y.px = bottomPointInfo[1];

		//calculate canvas unit
		getCanvas();
		calculateCanvasUnit();

		// Find r.z
		var yAxis = {};
		
		yAxis.slope = (rVP.y.px - lVP.y.px)/(rVP.x.px - lVP.x.px) || 0;
		r.z.rad = Math.atan(yAxis.slope);

		//to cover the full 360
		if (rVP.x.px < f.x.px && rVP.y.px > f.y.px){ 
			r.z.rad = r.z.rad + Math.PI; 
		} 
		else if (rVP.x.px < f.x.px && rVP.y.px < f.y.px){
			r.z.rad = r.z.rad - Math.PI;
		}

		r.z.deg = Math.round(deg(r.z.rad));

		//Rotate points a r.z angle back. Store in intermediate variables.
		l$VP.x.px = Math.cos(-r.z.rad) * (lVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (lVP.y.px - f.y.px);
		l$VP.y.px = Math.sin(-r.z.rad) * (lVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (lVP.y.px - f.y.px);

		t$VP.x.px = Math.cos(-r.z.rad) * (tVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (tVP.y.px - f.y.px);
		t$VP.y.px = Math.sin(-r.z.rad) * (tVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (tVP.y.px - f.y.px);

		r$VP.x.px = Math.cos(-r.z.rad) * (rVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (rVP.y.px - f.y.px);
		r$VP.y.px = Math.sin(-r.z.rad) * (rVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (rVP.y.px - f.y.px);

		b$VP.x.px = Math.cos(-r.z.rad) * (bVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (bVP.y.px - f.y.px);
		b$VP.y.px = Math.sin(-r.z.rad) * (bVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (bVP.y.px - f.y.px);

		// Distances to Focus Point
		l$VP.d.px = l$VP.x.px;
		r$VP.d.px = r$VP.x.px;
		t$VP.d.px = t$VP.y.px;
		b$VP.d.px = b$VP.y.px;

		// Calculate radius so that both l$VP.d and r$VP.d are inverts of eachother 
		//(or t$VP.d and b$VP.d in case one point is located at infinite distance, or fallback canvasUnit(radius.px=1) in case not enough info to know for sure).
		radius.px = Math.sqrt(Math.abs(l$VP.d.px * r$VP.d.px)) || Math.sqrt(Math.abs(t$VP.d.px * b$VP.d.px)) || canvasUnit; 
		// Check for division by zero
		if (canvasUnit == 0 || Math.abs(canvasUnit) < 0.0001) {
			canvasUnit = 1; // Fallback to prevent crash
		}
		radius.canvasUnit = radius.px/canvasUnit;

		// Calculate fov from radius value
		fov.rad = 2 * Math.atan(1/radius.canvasUnit);
		fov.deg = Math.round(deg(fov.rad));

		// rx, ry, rz

		r.y.rad = Math.atan(l$VP.d.px/radius.px)+Math.PI/2;
		if (isNaN(r.y.rad))	r.y.rad = Math.atan(r$VP.d.px/radius.px);
		
		r.y.deg = Math.round(deg(r.y.rad));

		r.x.rad = Math.atan(b$VP.d.px/radius.px);
		if (isNaN(r.x.rad))	r.x.rad = Math.atan(t$VP.d.px/radius.px) + Math.PI/2;

		r.x.deg = Math.round(deg(r.x.rad));

		// package values into an array and send back to panel
		var varArray = [f.x.px, f.y.px, fov.deg, r.x.deg, r.y.deg, r.z.deg, fov.axis, canvas.h, canvas.w]

		sendVarArray.data = varArray;
		sendVarArray.dispatch();
	}

//CONSTRUCT
	function update()
	{
		try { app.activeDocument.pathItems.getByName(pathName).remove(); } catch(e) {}
		construct();
	}

	function construct()
	{
		//Save current unit preferences to be able to set back afterwards, then switch to pixels
		var startRulerUnits = app.preferences.rulerUnits;
		var startTypeUnits = app.preferences.typeUnits;
		app.preferences.rulerUnits = Units.PIXELS;
		app.preferences.typeUnits = TypeUnits.PIXELS;

		// calculate point coordinates
		calculatePointCoordinates();
	    
	    // Focus PathPoint and SubPath Info.
	    focusPoint = new PathPointInfo;
	    focusPoint.kind = PointKind.CORNERPOINT;
	    focusPoint.anchor = [f.x.px, f.y.px];
	    focusPoint.leftDirection = focusPoint.anchor;
	    focusPoint.rightDirection = focusPoint.anchor;

	    var focusPointSubPath = new SubPathInfo();
	    focusPointSubPath.closed = false;
	    focusPointSubPath.operation = ShapeOperation.SHAPEADD;
	    focusPointSubPath.entireSubPath = [focusPoint];

		// Circle PathPoints and SubPathInfo. Currently not in use.
		/*
			lCircle = new PathPointInfo ;
			lCircle.kind = PointKind.CORNERPOINT;
			lCircle.anchor = [lCirclePoint.x, lCirclePoint.y];
			lCircle.leftDirection = [lLeftBezierPoint.x, lLeftBezierPoint.y];
			lCircle.rightDirection = [lRightBezierPoint.x, lRightBezierPoint.y];

			tCircle = new PathPointInfo ; 
			tCircle.kind = PointKind.CORNERPOINT;
			tCircle.anchor = [tCirclePoint.x, tCirclePoint.y];
			tCircle.leftDirection = [tLeftBezierPoint.x, tLeftBezierPoint.y];
			tCircle.rightDirection = [tRightBezierPoint.x, tRightBezierPoint.y];

			rCircle = new PathPointInfo ; 
			rCircle.kind= PointKind.CORNERPOINT;
			rCircle.anchor = [rCirclePoint.x, rCirclePoint.y];
			rCircle.leftDirection = [rLeftBezierPoint.x, rLeftBezierPoint.y];
			rCircle.rightDirection = [rRightBezierPoint.x, rRightBezierPoint.y];

			bCircle = new PathPointInfo ; 
			bCircle.kind = PointKind.CORNERPOINT;
			bCircle.anchor = [bCirclePoint.x, bCirclePoint.y];
			bCircle.leftDirection = [bLeftBezierPoint.x, bLeftBezierPoint.y];
			bCircle.rightDirection = [bRightBezierPoint.x, bRightBezierPoint.y];

			var circleSubPath = new SubPathInfo();
			circleSubPath.closed = true;
			circleSubPath.operation = ShapeOperation.SHAPEADD;
			circleSubPath.entireSubPath=[lCircle, tCircle, rCircle, bCircle];
		*/

		//Left PathPoint & SubPath Info
		leftPoint = new PathPointInfo;
		leftPoint.kind= PointKind.CORNERPOINT;
		leftPoint.anchor = [lVP.x.px, lVP.y.px];
		leftPoint.leftDirection = leftPoint.anchor;
		leftPoint.rightDirection = leftPoint.anchor;

		var leftPointSubPath= new SubPathInfo();
		leftPointSubPath.closed= false;
		leftPointSubPath.operation= ShapeOperation.SHAPEADD;
		leftPointSubPath.entireSubPath= [leftPoint];

		// Top PathPoint & SubPath Info
		topPoint = new PathPointInfo;
		topPoint.kind= PointKind.CORNERPOINT;
		topPoint.anchor = [tVP.x.px, tVP.y.px];
		topPoint.leftDirection = topPoint.anchor;
		topPoint.rightDirection = topPoint.anchor;

		var topPointSubPath= new SubPathInfo();
		topPointSubPath.closed= false;
		topPointSubPath.operation= ShapeOperation.SHAPEADD;
		topPointSubPath.entireSubPath= [topPoint];	

		// Right PathPoint & SubPath Info 
		rightPoint = new PathPointInfo;
		rightPoint.kind= PointKind.CORNERPOINT;
		rightPoint.anchor = [rVP.x.px, rVP.y.px];
		rightPoint.leftDirection = rightPoint.anchor;
		rightPoint.rightDirection = rightPoint.anchor;

		var rightPointSubPath= new SubPathInfo();
		rightPointSubPath.closed= false;
		rightPointSubPath.operation= ShapeOperation.SHAPEADD;
		rightPointSubPath.entireSubPath= [rightPoint];

	    // Bottom PathPoint & SubPath Info 
		bottomPoint = new PathPointInfo;
		bottomPoint.kind= PointKind.CORNERPOINT;
		bottomPoint.anchor = [bVP.x.px, bVP.y.px];
		bottomPoint.leftDirection = bottomPoint.anchor;
		bottomPoint.rightDirection = bottomPoint.anchor;

		var bottomPointSubPath= new SubPathInfo();
		bottomPointSubPath.closed= false;
		bottomPointSubPath.operation= ShapeOperation.SHAPEADD;
		bottomPointSubPath.entireSubPath= [bottomPoint];	

		var vpArray = [focusPointSubPath, leftPointSubPath, topPointSubPath, rightPointSubPath, bottomPointSubPath];

		// emit Rays from VP or draw paralell lines at an angle if VP located at infinite distance.
		if (r.y.rad==0 || r.y.rad==Math.PI || r.y.rad==-Math.PI){
			var lVPRays = paralellRaysTracing(r.z.rad);
		} else {
			var lVPRays = rayTracing(lVP.x.px, lVP.y.px);
		}
	   	
	   	if (r.x.rad==0 || r.x.rad==Math.PI || r.x.rad==-Math.PI){
			var tVPRays = paralellRaysTracing(r.z.rad+Math.PI/2);
		} else {
			var tVPRays = rayTracing(tVP.x.px, tVP.y.px);
		} 

		if (r.y.rad==Math.PI/2 || r.y.rad==-Math.PI/2){
			var rVPRays = paralellRaysTracing(r.z.rad);
		} else {
	    	var rVPRays = rayTracing(rVP.x.px, rVP.y.px);
		}

		if (r.x.rad==Math.PI/2 || r.x.rad==-Math.PI/2){
	    	var bVPRays = paralellRaysTracing(r.z.rad+Math.PI/2);
	    } else {
	    	var bVPRays = rayTracing(bVP.x.px, bVP.y.px);
	    }

	    var VPRays= undefined;

	    // Pick which VPs to display depending on user settings.
	    if (vpCycle=='top')
	    {
	    	VPRays = vpArray.concat(tVPRays, lVPRays, rVPRays);
		} 
		else if (vpCycle=='right')
		{
			VPRays = vpArray.concat(rVPRays, tVPRays, bVPRays);
		}
		else if (vpCycle=='bottom')
		{
			VPRays = vpArray.concat(bVPRays, rVPRays, lVPRays);
		}
		else if (vpCycle=='left')
		{
			VPRays = vpArray.concat(lVPRays, bVPRays, tVPRays);
		}

		// Create the pathItem
	    var raysPathItem = app.activeDocument.pathItems.add(pathName, VPRays);

		//Reset app preferences
		app.preferences.rulerUnits = startRulerUnits;
		app.preferences.typeUnits = startTypeUnits;
	}

//CALCULATION
	if (!Math.sign) 
	{
		Math.sign = function(x) { return ((x > 0) - (x < 0)) || +x; }
	}

	function rad(deg) 
	{
		return deg * Math.PI /180;
	}

	function deg(rad)
	{
		return rad * 180 / Math.PI;
	}

	function calculateCanvasUnit()
	{
		if (fov.axis == 'h')
		{
			canvasUnit = (1/2)* canvas.w;
		} 
		else if (fov.axis == 'v')
		{
			canvasUnit = (1/2)* canvas.h;
		}
		else if (fov.axis == 'k')
		{
			canvasUnit = Math.round((1/2)*Math.sqrt(Math.pow(canvas.h,2)+Math.pow(canvas.w,2)));
		}
	}
	function calculatePointCoordinates()
	{
		//calculate Canvas Unit
		calculateCanvasUnit();

		//calculate radius
		radius.canvasUnit= 1/(Math.tan((1/2)*fov.rad));
		radiusUnit = radius.canvasUnit * canvasUnit;
		radius.px = radiusUnit;

		// calculate points to focus point distances
		if(r.y.rad==0){
			lVP.d.radiusUnit=-Infinity;
		} else if (r.y.rad == Math.PI || r.y.rad==-Math.PI){
			lVP.d.radiusUnit=Infinity;
		} else {
			lVP.d.radiusUnit= Math.tan(r.y.rad - Math.PI/2);
		}
		
		if(r.x.rad==0){
			tVP.d.radiusUnit=-Infinity;
		} else if (r.x.rad == Math.PI || r.x.rad==-Math.PI){
			tVP.d.radiusUnit=Infinity;
		} else {
			tVP.d.radiusUnit= Math.tan(r.x.rad - Math.PI/2);
		}
		
		if(r.y.rad==Math.PI/2){
			rVP.d.radiusUnit= Infinity;
		} else if (r.y.rad==-Math.PI/2) {
			rVP.d.radiusUnit= -Infinity;
		} else {
			rVP.d.radiusUnit= Math.tan(r.y.rad);
		}

		if(r.x.rad==Math.PI/2){
			bVP.d.radiusUnit= Infinity;
		} else if (r.x.rad==-Math.PI/2) {
			bVP.d.radiusUnit= -Infinity;
		} else {
			bVP.d.radiusUnit= Math.tan(r.x.rad);	
		}

		//Calculate points coordinates

		lVP.x.px= Math.round(f.x.px + lVP.d.radiusUnit * Math.cos(r.z.rad) * radiusUnit);
		if (isNaN(lVP.x.px)) lVP.x.px = f.x.px; 
		lVP.y.px= Math.round(f.y.px + lVP.d.radiusUnit * Math.sin(r.z.rad) * radiusUnit);
		if (isNaN(lVP.y.px)) lVP.y.px = f.y.px;

		rVP.x.px = Math.round(f.x.px + rVP.d.radiusUnit * Math.cos(r.z.rad) * radiusUnit);
		if (isNaN(rVP.x.px)) rVP.x.px = f.x.px; 
		rVP.y.px = Math.round(f.y.px + rVP.d.radiusUnit * Math.sin(r.z.rad) * radiusUnit);
		if (isNaN(rVP.y.px)) rVP.y.px = f.y.px;

		tVP.x.px = Math.round(f.x.px - tVP.d.radiusUnit * Math.sin(r.z.rad) * radiusUnit);
		if (isNaN(tVP.x.px)) tVP.x.px = f.x.px; 
		tVP.y.px = Math.round(f.y.px + tVP.d.radiusUnit * Math.cos(r.z.rad) * radiusUnit);
		if (isNaN(tVP.y.px)) tVP.y.px = f.y.px; 

		bVP.x.px = Math.round(f.x.px - bVP.d.radiusUnit * Math.sin(r.z.rad) * radiusUnit);
		if (isNaN(bVP.x.px)) bVP.x.px = f.x.px; 
		bVP.y.px = Math.round(f.y.px + bVP.d.radiusUnit * Math.cos(r.z.rad) * radiusUnit);
		if (isNaN(bVP.y.px)) bVP.y.px = f.y.px; 
		
		//Calculate all 12 point values for the creation of a f centered and r radiused circle. Currently not in use.
		/*
			//left Point
			lCirclePoint.x = f.x.px - radius.px;
			lCirclePoint.y = f.y.px;

			lLeftBezierPoint.x = f.x.px - radius.px;
			lLeftBezierPoint.y = f.y.px - radius.px * bezierRatio;

			lRightBezierPoint.x = f.x.px - radius.px;
			lRightBezierPoint.y = f.y.px + radius.px * bezierRatio;

			//top Point
			tCirclePoint.x = f.x.px;
			tCirclePoint.y = f.y.px - radius.px;

			tLeftBezierPoint.x = f.x.px + radius.px * bezierRatio;
			tLeftBezierPoint.y = f.y.px - radius.px;

			tRightBezierPoint.x = f.x.px - radius.px * bezierRatio;
			tRightBezierPoint.y = f.y.px - radius.px;

			//right Point
			rCirclePoint.x= f.x.px + radius.px;
			rCirclePoint.y= f.y.px;

			rLeftBezierPoint.x= f.x.px + radius.px;
			rLeftBezierPoint.y= f.y.px + radius.px * bezierRatio;

			rRightBezierPoint.x= f.x.px + radius.px ;
			rRightBezierPoint.y = f.y.px - radius.px * bezierRatio;

			//bottom Point
			bCirclePoint.x= f.x.px;
			bCirclePoint.y= f.y.px + radius.px;

			bLeftBezierPoint.x= f.x.px - radius.px * bezierRatio;
			bLeftBezierPoint.y= f.y.px + radius.px;

			bRightBezierPoint.x= f.x.px + radius.px * bezierRatio;
			bRightBezierPoint.y = f.y.px + radius.px;
		*/
	}

//RAY TRACING
	function paralellRaysTracing (radAngle)
	{
		// variables declaration
		var rays=[];
		var numberOfRays=maxNumberOfRays/2;
		var maxOffset = undefined;
	 	var minOffset = undefined;

	 	// Calculate the slope of the rays
	 	if (radAngle==Math.PI/2){ var slope = Infinity;} 
	 	else if (radAngle==-Math.PI/2){ var slope = -Infinity;} 
	 	else 
	 	{
	 		var slope = Math.tan(radAngle);
	 	}

	 	// All lines (being paralells) have the same slope. We vary offset. 
	 	// We need to determine min and max offsets.
	 	if (slope == Infinity || slope==-Infinity){} //special case : vertical rays}
		else if (slope >= 0)
		{
			//line furthest away cross top right corner. nearest line crosses bottom left corner.
			maxOffset = canvas.h;
			minOffset = -slope * canvas.w ;
			
		} else if (slope < 0) 
		{
			//line furthest away cross bottom right corner. nearest line crosses top left corner.
			maxOffset=canvas.h - slope * canvas.w;
			minOffset=0;
		}
		
		var Δoffset = maxOffset-minOffset;
		// Check for division by zero
		if (numberOfRays == 0 || isNaN(numberOfRays)) {
			numberOfRays = 1; // Fallback to prevent crash
		}
		var incr = Δoffset/numberOfRays;

		if( slope == Infinity || slope == - Infinity)
		{	
			//special case : need to generate vertical lines across canvas.w
			for (var i = numberOfRays; i>=0; i--)
			{
				var offset = i * canvas.w/numberOfRays;

				var firstPoint = new PathPointInfo;
		        firstPoint.kind = PointKind.CORNERPOINT;
		        firstPoint.anchor = [offset,0];
		        firstPoint.leftDirection = firstPoint.anchor;
		        firstPoint.rightDirection = firstPoint.anchor;

		        var secondPoint = new PathPointInfo;
		        secondPoint.kind = PointKind.CORNERPOINT;
		        secondPoint.anchor = [offset, canvas.h];
		        secondPoint.leftDirection = secondPoint.anchor;
		        secondPoint.rightDirection = secondPoint.anchor;

		        rays[i] = new SubPathInfo();
				rays[i].closed= false;
				rays[i].operation= ShapeOperation.SHAPEADD;
				rays[i].entireSubPath= [firstPoint, secondPoint];
			}
		}
		else
		{
			for (var i = numberOfRays; i>=0; i--)
			{
				var offset = i * incr + minOffset;

				//calculate crossing points between line equation and each canvas border line.
				var lCrossPoint={};
					lCrossPoint.x=0;
					lCrossPoint.y=offset;
				var tCrossPoint={};
					// Check for division by zero (horizontal line, slope = 0)
					if (Math.abs(slope) < 0.0001) {
						tCrossPoint.x = undefined; // Horizontal line doesn't cross top border
						tCrossPoint.y = 0;
					} else {
						tCrossPoint.x=-offset/slope;
						tCrossPoint.y=0;
					}
				var rCrossPoint={};
					rCrossPoint.x=canvas.w;
					rCrossPoint.y=slope * canvas.w + offset;
				var bCrossPoint={};
					// Check for division by zero (horizontal line, slope = 0)
					if (Math.abs(slope) < 0.0001) {
						bCrossPoint.x = undefined; // Horizontal line doesn't cross bottom border
						bCrossPoint.y = canvas.h;
					} else {
						bCrossPoint.x=(canvas.h-offset)/slope;
						bCrossPoint.y=canvas.h;
					}

				// First point coordinates finding
				// We pick the first of the cross point that is within border segment (within canvas).
				var firstCrossPoint={};
				var secondCrossPoint={};

				if (tCrossPoint.x !== undefined && 0 <= tCrossPoint.x && tCrossPoint.x <= canvas.w)
				{
					firstCrossPoint.x = tCrossPoint.x;
					firstCrossPoint.y = tCrossPoint.y;
				}
				else if (rCrossPoint.y !== undefined && 0 <= rCrossPoint.y && rCrossPoint.y <= canvas.h)
				{
					firstCrossPoint.x = rCrossPoint.x;
					firstCrossPoint.y = rCrossPoint.y;
				}
				else if (bCrossPoint.x !== undefined && 0 <= bCrossPoint.x && bCrossPoint.x <= canvas.w) 
				{
					firstCrossPoint.x = bCrossPoint.x;
					firstCrossPoint.y = bCrossPoint.y;
				}
				else if (lCrossPoint.y !== undefined && 0 <= lCrossPoint.y && lCrossPoint.y <= canvas.h)
				{
					firstCrossPoint.x = lCrossPoint.x;
					firstCrossPoint.y = lCrossPoint.y;
				}
				else 
				{
					rays.splice(i,1);
					continue;
				}

				// Second point coordinates finding (we do the same as above in reverse order to assure we will not find the same point twice)
				if (lCrossPoint.y !== undefined && 0 <= lCrossPoint.y && lCrossPoint.y <= canvas.h)
				{
					secondCrossPoint.x = lCrossPoint.x;
					secondCrossPoint.y = lCrossPoint.y;
				}
				else if (bCrossPoint.x !== undefined && 0 <= bCrossPoint.x && bCrossPoint.x <= canvas.w)
				{
					secondCrossPoint.x = bCrossPoint.x;
					secondCrossPoint.y = bCrossPoint.y;
				}
				else if (rCrossPoint.y !== undefined && 0 <= rCrossPoint.y && rCrossPoint.y <= canvas.h)
				{
					secondCrossPoint.x = rCrossPoint.x;
					secondCrossPoint.y = rCrossPoint.y;
				}
				else if (tCrossPoint.x !== undefined && 0 <= tCrossPoint.x && tCrossPoint.x <= canvas.w)
				{
					secondCrossPoint.x = tCrossPoint.x;
					secondCrossPoint.y = tCrossPoint.y;
				}
				else
				{
					rays.splice(i,1);
					continue;
				}

				//create the PathPoints and subPath Infos
		        var firstPoint = new PathPointInfo;
		        firstPoint.kind = PointKind.CORNERPOINT;
		        firstPoint.anchor = [firstCrossPoint.x,firstCrossPoint.y];
		        firstPoint.leftDirection = firstPoint.anchor;
		        firstPoint.rightDirection = firstPoint.anchor;

		        var secondPoint = new PathPointInfo;
		        secondPoint.kind = PointKind.CORNERPOINT;
		        secondPoint.anchor = [secondCrossPoint.x, secondCrossPoint.y];
		        secondPoint.leftDirection = secondPoint.anchor;
		        secondPoint.rightDirection = secondPoint.anchor;

		        rays[i] = new SubPathInfo();
				rays[i].closed= false;
				rays[i].operation= ShapeOperation.SHAPEADD;
				rays[i].entireSubPath= [firstPoint, secondPoint];
			}
		}
		//pass out array
		return rays;
	}

	function rayTracing(x, y)
	{
		// variables declarations
		var deltaAngle = {};
		var minAngle = {};
		var maxAngle = {};
		var numberOfRays= undefined;
		var originalMinAngle = {};
		

		if (0 <= x && x <= canvas.w && 0 <= y && y <= canvas.h)
		// variable definitions if point is located within canvas area.
		{
			//rays will be emited in all directions every 5°.
			deltaAngle.deg = 360;
			minAngle.deg = 0;
			maxAngle.deg = 360;
			numberOfRays = maxNumberOfRays;
			originalMinAngle.deg = 0;
		} 
		else
		{
			// if point located outside canvas ; look angles btwn point and relvnt canvas corner pt to determine which rays to render.
			// angles to each corner point.
			// Check for division by zero cases
			var tl = (Math.abs(x) < 0.0001) ? (y >= 0 ? Math.PI/2 : -Math.PI/2) : Math.atan(y/x);
			var tr = (Math.abs(x-canvas.w) < 0.0001) ? (y >= 0 ? Math.PI/2 : -Math.PI/2) : Math.atan(y/(x-canvas.w));
			var bl = (Math.abs(x) < 0.0001) ? ((y-canvas.h) >= 0 ? Math.PI/2 : -Math.PI/2) : Math.atan((y-canvas.h)/ x);
			var br = (Math.abs(x-canvas.w) < 0.0001) ? ((y-canvas.h) >= 0 ? Math.PI/2 : -Math.PI/2) : Math.atan((y-canvas.h)/(x-canvas.w));

			// handling exceptions
			if (x > 0 && x < canvas.w && y < 0){
				tl = tl + Math.PI;
				bl = bl + Math.PI;
			}
			if (x > 0 && x < canvas.w && y > canvas.h){
				tr = tr + Math.PI;
				br = br + Math.PI;
			}
			
			//find which angles are relevant.
			//minAngle is starting point, maxAngle is ending point.
			maxAngle.rad = Math.max(tl, tr, bl, br);
			maxAngle.deg = deg(maxAngle.rad);

			minAngle.rad = Math.min(tl, tr, bl, br);
			minAngle.deg = deg(minAngle.rad);

			deltaAngle.rad = maxAngle.rad - minAngle.rad;
			deltaAngle.deg = deg(deltaAngle.rad);

			//Half as many rays as if point was located inside canvas.
			numberOfRays = maxNumberOfRays/2;
		}

		var rays = [];
		// Check for division by zero
		if (numberOfRays == 0 || isNaN(numberOfRays)) {
			numberOfRays = 1; // Fallback to prevent crash
		}
		var incr = deltaAngle.deg/numberOfRays;


		for(var i =numberOfRays; i>=0; i--)
		// Loop calculates where each ray intersects with the canvas and define coordinates for 2 points for each segment.
		{
			var angle = {};
				angle.deg = minAngle.deg + i * incr;
				angle.rad = rad(angle.deg);

			//location where ray crosses each border line. (/!\ line not segment).
			var tanAngle = Math.tan(angle.rad);
			var lCrossPoint={};
				lCrossPoint.x=0;
				lCrossPoint.y=y - x * tanAngle;
			var tCrossPoint={};
				// Check for division by zero (vertical ray, tan = Infinity or angle = 0/PI)
				if (Math.abs(tanAngle) < 0.0001 || !isFinite(tanAngle)) {
					tCrossPoint.x = undefined; // Vertical or horizontal ray
					tCrossPoint.y = 0;
				} else {
					tCrossPoint.x=x - (y / tanAngle);
					tCrossPoint.y=0;
				}
			var rCrossPoint={};
				rCrossPoint.x=canvas.w;
				rCrossPoint.y=y + (canvas.w - x) * tanAngle;
			var bCrossPoint={};
				// Check for division by zero (vertical ray, tan = Infinity or angle = 0/PI)
				if (Math.abs(tanAngle) < 0.0001 || !isFinite(tanAngle)) {
					bCrossPoint.x = undefined; // Vertical or horizontal ray
					bCrossPoint.y = canvas.h;
				} else {
					bCrossPoint.x=x + (canvas.h - y) / tanAngle;
					bCrossPoint.y=canvas.h;
				}

			var firstCrossPoint={};
			var secondCrossPoint={};

			// First point coordinates finding
			// We pick the first of the cross point that is within border segment (within canvas).
			if (tCrossPoint.x !== undefined && 0 <= tCrossPoint.x && tCrossPoint.x <= canvas.w)
			{
				firstCrossPoint.x = tCrossPoint.x;
				firstCrossPoint.y = tCrossPoint.y;
			}
			else if (rCrossPoint.y !== undefined && 0 <= rCrossPoint.y && rCrossPoint.y <= canvas.h)
			{
				firstCrossPoint.x = rCrossPoint.x;
				firstCrossPoint.y = rCrossPoint.y;
			}
			else if (bCrossPoint.x !== undefined && 0 <= bCrossPoint.x && bCrossPoint.x <= canvas.w) 
			{
				firstCrossPoint.x = bCrossPoint.x;
				firstCrossPoint.y = bCrossPoint.y;
			}
			else if (lCrossPoint.y !== undefined && 0 <= lCrossPoint.y && lCrossPoint.y <= canvas.h)
			{
				firstCrossPoint.x = lCrossPoint.x;
				firstCrossPoint.y = lCrossPoint.y;
			}
			else 
			{
				rays.splice(i,1);
				continue;
			}

			// Second point coordinates finding 
			// We do the same as above in reverse order to assure we will not find the same point twice).
			if (lCrossPoint.y !== undefined && 0 <= lCrossPoint.y && lCrossPoint.y <= canvas.h)
			{
				secondCrossPoint.x = lCrossPoint.x;
				secondCrossPoint.y = lCrossPoint.y;
			}
			else if (bCrossPoint.x !== undefined && 0 <= bCrossPoint.x && bCrossPoint.x <= canvas.w)
			{
				secondCrossPoint.x = bCrossPoint.x;
				secondCrossPoint.y = bCrossPoint.y;
			}
			else if (rCrossPoint.y !== undefined && 0 <= rCrossPoint.y && rCrossPoint.y <= canvas.h)
			{
				secondCrossPoint.x = rCrossPoint.x;
				secondCrossPoint.y = rCrossPoint.y;
			}
			else if (tCrossPoint.x !== undefined && 0 <= tCrossPoint.x && tCrossPoint.x <= canvas.w)
			{
				secondCrossPoint.x = tCrossPoint.x;
				secondCrossPoint.y = tCrossPoint.y;
			}
			else
			{
				rays.splice(i,1);
				continue;
			}

			//Create the PathPoints and SubPathInfos
	        var firstPoint = new PathPointInfo;
	        firstPoint.kind = PointKind.CORNERPOINT;
	        firstPoint.anchor = [firstCrossPoint.x,firstCrossPoint.y];
	        firstPoint.leftDirection = firstPoint.anchor;
	        firstPoint.rightDirection = firstPoint.anchor;

	        var secondPoint = new PathPointInfo;
	        secondPoint.kind = PointKind.CORNERPOINT;
	        secondPoint.anchor = [secondCrossPoint.x, secondCrossPoint.y];
	        secondPoint.leftDirection = secondPoint.anchor;
	        secondPoint.rightDirection = secondPoint.anchor;

	        rays[i] = new SubPathInfo();
			rays[i].closed= false;
			rays[i].operation= ShapeOperation.SHAPEADD;
			rays[i].entireSubPath= [firstPoint, secondPoint];
		}

		//Pass out the array of segments definitions.
		return rays ;
	}

// PERSPECTIVE MATCH
	function lVPMatch()
	{
		try 
		{
			app.activeDocument.pathItems.getByName(lVPPathName).select();
		}
		catch (e)
		{
			app.activeDocument.pathItems.add(lVPPathName, []);
		}
	}

	function rVPMatch()
	{
		try 
		{
			app.activeDocument.pathItems.getByName(rVPPathName).select();
		}
		catch (e)
		{
			app.activeDocument.pathItems.add(rVPPathName, []);
		}
	}

	function tVPMatch()
	{
		try 
		{
			app.activeDocument.pathItems.getByName(tVPPathName).select();
		}
		catch (e)
		{
			app.activeDocument.pathItems.add(tVPPathName, []);
		}
	}

	function bVPMatch()
	{
		try 
		{
			app.activeDocument.pathItems.getByName(bVPPathName).select();
		}
		catch (e)
		{
			app.activeDocument.pathItems.add(bVPPathName, []);
		}
	}

	function deselectVPMatch()
	{
		app.activeDocument.pathItems.getByName(lVPPathName).deselect();
		app.activeDocument.pathItems.getByName(rVPPathName).deselect();
		app.activeDocument.pathItems.getByName(tVPPathName).deselect();
		app.activeDocument.pathItems.getByName(bVPPathName).deselect();
	}

	function clear(VP)
	{
		if (VP=='lVP')
		{
			pathToClear=lVPPathName;
		}
		else if (VP=='rVP')
		{
			pathToClear=rVPPathName;
		}
		else if (VP=='tVP')
		{
			pathToClear=tVPPathName;
		}
		else if (VP=='bVP') 
		{
			pathToClear=bVPPathName;
		}
		try 
		{
			app.activeDocument.pathItems.getByName(pathToClear).select();
			app.activeDocument.pathItems.getByName(pathToClear).remove();
			app.activeDocument.pathItems.add(pathToClear, []);
		} catch (e)
		{}
	}

	function perspectiveMatch()
	{
		checkValid = function(pathName)
		{
			//a user defined pathItem is valid if it contains 1 subPathItem containing only one point, or 2 subPathItems containing 2 points each.
			var valid = undefined;
			try { var subPathCount = app.activeDocument.pathItems.getByName(pathName).subPathItems.length; }
			catch(e) { var subPathCount = 0; }
			
			if (subPathCount== 1)
			{
				var PointCount = app.activeDocument.pathItems.getByName(pathName).subPathItems[0].pathPoints.length;
				if (PointCount!==1)
				{
					valid=false;
				}
				else
				{
					valid='point';
				}
			}
			else if (subPathCount==2) 
			{
				var firstSubPathPointCount = app.activeDocument.pathItems.getByName(pathName).subPathItems[0].pathPoints.length;
				var secondSubPathPointCount = app.activeDocument.pathItems.getByName(pathName).subPathItems[1].pathPoints.length;
				if (firstSubPathPointCount!==2 || secondSubPathPointCount!==2)
				{
					valid=false;
				}
				else
				{
					valid='paths';
				}
			} 
			else { valid=false; }
			return valid;
		}

		//check user inputs

		lVPValid = checkValid(lVPPathName);
		tVPValid = checkValid(tVPPathName);
		rVPValid = checkValid(rVPPathName);
		bVPValid = checkValid(bVPPathName);

		switch (vpMatchCycle)
		{
			case 'top': 
				var vpInfo = [lVPValid, tVPValid, rVPValid]; break;
			case 'right':
				var vpInfo = [tVPValid, rVPValid, bVPValid]; break;
			case 'bottom':
				var vpInfo = [rVPValid, bVPValid, lVPValid]; break;
			case 'left':
				var vpInfo = [bVPValid, lVPValid, tVPValid]; break;
		}

		//filter out invalid paths
		var validVPInfo = [];
		for (var i = 0 ; i<vpInfo.length ; i++)
		{
			if (vpInfo[i])
			{
				validVPInfo.push(vpInfo[i]);
			}
		}
		
		//we must have 3 valid paths to proceed.
		if (validVPInfo.length!==3)
		{ 
			alert('Invalid pathItems');
		}
		else
		{
			findPoint=function (vpValid, vpPathName)
			{
				var point = undefined;

				//user can have defined point directly or used a pair of guides.
				if (vpValid=='point') 
				{
					var onlyPoint = app.activeDocument.pathItems.getByName(vpPathName).subPathItems[0].pathPoints[0].anchor;
					point = onlyPoint;
				} 
				else if (vpValid=='paths')
				{
					var matchPoint1 = app.activeDocument.pathItems.getByName(vpPathName).subPathItems[0].pathPoints[0].anchor;
					var matchPoint2 = app.activeDocument.pathItems.getByName(vpPathName).subPathItems[0].pathPoints[1].anchor;
					var matchPoint3 = app.activeDocument.pathItems.getByName(vpPathName).subPathItems[1].pathPoints[0].anchor;
					var matchPoint4 = app.activeDocument.pathItems.getByName(vpPathName).subPathItems[1].pathPoints[1].anchor;
				
					twoLinesCrossPoint = function(point1, point2, point3, point4)
					{
						//calculate intersecting point between two lines defined using 2 points each.
						pt1={}; pt2={}; pt3={}; pt4={};
						pt1.x=point1[0]; pt1.y=point1[1];
						pt2.x=point2[0]; pt2.y=point2[1];
						pt3.x=point3[0]; pt3.y=point3[1];
						pt4.x=point4[0]; pt4.y=point4[1];

						var line12 = {};
						var line34 = {};

						// Check for division by zero - parallel vertical lines
						if (Math.abs(pt1.x - pt2.x) < 0.0001) {
							line12.slope = Infinity;
							line12.offset = pt1.x; // Store x-intercept for vertical line
						} else {
							line12.slope = (pt1.y - pt2.y)/(pt1.x - pt2.x);
							line12.offset = pt1.y - line12.slope * pt1.x;
						}

						if (Math.abs(pt3.x - pt4.x) < 0.0001) {
							line34.slope = Infinity;
							line34.offset = pt3.x; // Store x-intercept for vertical line
						} else {
							line34.slope = (pt3.y - pt4.y)/(pt3.x - pt4.x);
							line34.offset = pt3.y - line34.slope * pt3.x;
						}

						// Check if lines are parallel (same slope)
						if (Math.abs(line12.slope - line34.slope) < 0.0001 || (line12.slope == Infinity && line34.slope == Infinity)) {
							// Lines are parallel, return midpoint or handle error
							return [undefined, undefined];
						}

						// Handle vertical line cases
						if (line12.slope == Infinity) {
							x = line12.offset;
							y = line34.slope * x + line34.offset;
						} else if (line34.slope == Infinity) {
							x = line34.offset;
							y = line12.slope * x + line12.offset;
						} else {
							x = Math.round((line34.offset - line12.offset)/(line12.slope - line34.slope));
							y = Math.round((line12.offset * line34.slope - line34.offset * line12.slope)/(line34.slope - line12.slope));
						}
						var coordinates=[x,y];

						return coordinates
					}

					point = twoLinesCrossPoint(matchPoint1, matchPoint2, matchPoint3, matchPoint4);
				}
				else if (!vpValid)
				{
					point = [undefined, undefined];
				}
				return point
			}
			
			switch (vpMatchCycle)
			{
				case 'top':
				{
					vpCycle='top';
					// fetch all points coordinates
					lVPcoordinates = findPoint(lVPValid, lVPPathName);
					rVPcoordinates = findPoint(rVPValid, rVPPathName);
					tVPcoordinates = findPoint(tVPValid, tVPPathName);

					lVP.x.px= lVPcoordinates[0];
					lVP.y.px= lVPcoordinates[1];

					rVP.x.px= rVPcoordinates[0];
					rVP.y.px= rVPcoordinates[1];

					tVP.x.px= tVPcoordinates[0];
					tVP.y.px= tVPcoordinates[1];

					//find f coordinates
					//is located at the intersecting between line (lVP-rVP) and line perpendicular to (lVP-rVP) crossing tVP (y and x Axis).
					var yAxis={};
					var xAxis={};

					// Check for division by zero
					if (Math.abs(rVP.x.px - lVP.x.px) < 0.0001) {
						alert("Unable to match user perspective guides: Left and Right vanishing points have same x-coordinate");
						return;
					}
					yAxis.slope = (rVP.y.px - lVP.y.px)/(rVP.x.px-lVP.x.px);
					yAxis.offset = (rVP.x.px * lVP.y.px - lVP.x.px * rVP.y.px)/(rVP.x.px - lVP.x.px);

					xAxis.slope = Math.tan(Math.atan(yAxis.slope) + Math.PI/2);
					xAxis.offset = tVP.y.px - xAxis.slope * tVP.x.px;

					// Check for parallel lines (division by zero)
					if (Math.abs(xAxis.slope - yAxis.slope) < 0.0001) {
						alert("Unable to match user perspective guides: Lines are parallel");
						return;
					}
					f.x.px = Math.round((yAxis.offset - xAxis.offset)/(xAxis.slope - yAxis.slope));
					f.y.px = Math.round((xAxis.offset * yAxis.slope - yAxis.offset * xAxis.slope)/(yAxis.slope - xAxis.slope));

					//check if f located on [lVP,rVP] segment. 
					//f must be located between lVP and rVP otherwise they're both lVPs or both rVPs which makes no sense.
					var segmentMinX = Math.min(lVP.x.px, rVP.x.px);
					var segmentMaxX = Math.max(lVP.x.px, rVP.x.px);
					var segmentMinY = Math.min(lVP.y.px, rVP.y.px);
					var segmentMaxY = Math.max(lVP.y.px, rVP.y.px);
					var fInvalid = f.x.px>segmentMaxX || f.x.px<segmentMinX || f.y.px>segmentMaxY || f.y.px<segmentMinY;
					
					if (fInvalid)
					{ 
						alert("Unable to match user perspective guides");
					} 
					else
					{	
						// if all is still well and good
						var wellAndGood=true;
						//find r.z
						r.z.rad = Math.atan(yAxis.slope);
						if (rVP.x.px < f.x.px && rVP.y.px > f.y.px){
							r.z.rad = r.z.rad + Math.PI;
						} 
						else if (rVP.x.px < f.x.px && rVP.y.px < f.y.px){
							r.z.rad = r.z.rad - Math.PI;
						}
						r.z.deg = Math.round(deg(r.z.rad));

						// project points a r.z angle back. 
						l$VP.x.px = Math.cos(-r.z.rad) * (lVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (lVP.y.px - f.y.px);
						l$VP.y.px = Math.sin(-r.z.rad) * (lVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (lVP.y.px - f.y.px);

						t$VP.x.px = Math.cos(-r.z.rad) * (tVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (tVP.y.px - f.y.px);
						t$VP.y.px = Math.sin(-r.z.rad) * (tVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (tVP.y.px - f.y.px);

						r$VP.x.px = Math.cos(-r.z.rad) * (rVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (rVP.y.px - f.y.px);
						r$VP.y.px = Math.sin(-r.z.rad) * (rVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (rVP.y.px - f.y.px);

						// distance values
						l$VP.d.px = l$VP.x.px;
						r$VP.d.px = r$VP.x.px;
						t$VP.d.px = t$VP.y.px;

						// fov
						getCanvas();
						calculateCanvasUnit();
						
						radius.px = Math.sqrt(Math.abs(l$VP.d.px * r$VP.d.px));
						// Check for division by zero
						if (canvasUnit == 0 || Math.abs(canvasUnit) < 0.0001) {
							canvasUnit = 1; // Fallback to prevent crash
						}
						radius.canvasUnit = radius.px/canvasUnit;

						fov.rad = 2 * Math.atan(1/radius.canvasUnit);
						fov.deg = Math.round(deg(fov.rad));

						// rx, ry
						r.y.rad = Math.atan(l$VP.d.px/radius.px)+Math.PI/2;
						r.y.deg = Math.round(deg(r.y.rad));

						r.x.rad = Math.atan(t$VP.d.px/radius.px)+Math.PI/2;
						r.x.deg = Math.round(deg(r.x.rad));
					}

					break;
				}
				case 'right':
				{
					vpCycle='right';
					// fetch all points coordinates
					tVPcoordinates = findPoint(tVPValid, tVPPathName);
					rVPcoordinates = findPoint(rVPValid, rVPPathName);
					bVPcoordinates = findPoint(bVPValid, bVPPathName);

					tVP.x.px= tVPcoordinates[0];
					tVP.y.px= tVPcoordinates[1];

					rVP.x.px= rVPcoordinates[0];
					rVP.y.px= rVPcoordinates[1];

					bVP.x.px= bVPcoordinates[0];
					bVP.y.px= bVPcoordinates[1];

					//find f coordinates
					//is located at the intersecting between line (tVP-bVP) and line perpendicular to (tVP-bVP) crossing rVP (x and y Axis).
					var xAxis={};
					var yAxis={};

					// Check for division by zero
					if (Math.abs(tVP.x.px - bVP.x.px) < 0.0001) {
						alert("Unable to match user perspective guides: Top and Bottom vanishing points have same x-coordinate");
						return;
					}
					xAxis.slope = (tVP.y.px - bVP.y.px)/(tVP.x.px-bVP.x.px);
					xAxis.offset = (tVP.x.px * bVP.y.px - bVP.x.px * tVP.y.px)/(tVP.x.px - bVP.x.px);

					yAxis.slope = Math.tan(Math.atan(xAxis.slope) + Math.PI/2);
					yAxis.offset = rVP.y.px - yAxis.slope * rVP.x.px;

					// Check for parallel lines (division by zero)
					if (Math.abs(xAxis.slope - yAxis.slope) < 0.0001) {
						alert("Unable to match user perspective guides: Lines are parallel");
						return;
					}
					f.x.px = Math.round((yAxis.offset - xAxis.offset)/(xAxis.slope - yAxis.slope));
					f.y.px = Math.round((xAxis.offset * yAxis.slope - yAxis.offset * xAxis.slope)/(yAxis.slope - xAxis.slope));

					//check if f located on [tVP,bVP] segment. 
					//f must be located between tVP and bVP otherwise they're both tVPs or both bVPs which makes no sense.
					var segmentMinX = Math.min(tVP.x.px, bVP.x.px);
					var segmentMaxX = Math.max(tVP.x.px, bVP.x.px);
					var segmentMinY = Math.min(tVP.y.px, bVP.y.px);
					var segmentMaxY = Math.max(tVP.y.px, bVP.y.px);
					var fInvalid = f.x.px>segmentMaxX || f.x.px<segmentMinX || f.y.px>segmentMaxY || f.y.px<segmentMinY;
					
					if (fInvalid)
					{ 
						alert("Unable to match user perspective guides");
					}
					else
					{
						// if all is still well and good
						var wellAndGood=true;
						//find r.z
						r.z.rad = Math.atan(yAxis.slope);
						if (rVP.x.px < f.x.px && rVP.y.px > f.y.px){
							r.z.rad = r.z.rad + Math.PI;
						} 
						else if (rVP.x.px < f.x.px && rVP.y.px < f.y.px){
							r.z.rad = r.z.rad - Math.PI;
						}
						r.z.deg = Math.round(deg(r.z.rad));		

						// project points a r.z angle back. 
						t$VP.x.px = Math.cos(-r.z.rad) * (tVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (tVP.y.px - f.y.px);
						t$VP.y.px = Math.sin(-r.z.rad) * (tVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (tVP.y.px - f.y.px);

						r$VP.x.px = Math.cos(-r.z.rad) * (rVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (rVP.y.px - f.y.px);
						r$VP.y.px = Math.sin(-r.z.rad) * (rVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (rVP.y.px - f.y.px);		
					
						b$VP.x.px = Math.cos(-r.z.rad) * (bVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (bVP.y.px - f.y.px);
						b$VP.y.px = Math.sin(-r.z.rad) * (bVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (bVP.y.px - f.y.px);

						// distance values
						t$VP.d.px = t$VP.y.px;
						r$VP.d.px = r$VP.x.px;
						b$VP.d.px = b$VP.y.px;

						// fov
						getCanvas();
						calculateCanvasUnit();

						radius.px = Math.sqrt(Math.abs(t$VP.d.px * b$VP.d.px));
						// Check for division by zero
						if (canvasUnit == 0 || Math.abs(canvasUnit) < 0.0001) {
							canvasUnit = 1; // Fallback to prevent crash
						}
						radius.canvasUnit = radius.px/canvasUnit;

						fov.rad = 2 * Math.atan(1/radius.canvasUnit);
						fov.deg = Math.round(deg(fov.rad));

						// rx, ry
						r.y.rad = Math.atan(r$VP.d.px/radius.px);
						r.y.deg = Math.round(deg(r.y.rad));

						r.x.rad = Math.atan(t$VP.d.px/radius.px)+Math.PI/2;
						r.x.deg = Math.round(deg(r.x.rad));
					}


					break;
				}
				case 'bottom':
				{
					vpCycle='bottom';
					// fetch all points coordinates
					rVPcoordinates = findPoint(rVPValid, rVPPathName);
					bVPcoordinates = findPoint(bVPValid, bVPPathName);
					lVPcoordinates = findPoint(lVPValid, lVPPathName);
					
					rVP.x.px= rVPcoordinates[0];
					rVP.y.px= rVPcoordinates[1];

					bVP.x.px= bVPcoordinates[0];
					bVP.y.px= bVPcoordinates[1];

					lVP.x.px= lVPcoordinates[0];
					lVP.y.px= lVPcoordinates[1];

					//find f coordinates
					//is located at the intersecting between line (lVP-rVP) and line perpendicular to (lVP-rVP) crossing bVP (y and x Axis).
					var yAxis={};
					var xAxis={};

					// Check for division by zero
					if (Math.abs(rVP.x.px - lVP.x.px) < 0.0001) {
						alert("Unable to match user perspective guides: Left and Right vanishing points have same x-coordinate");
						return;
					}
					yAxis.slope = (rVP.y.px - lVP.y.px)/(rVP.x.px-lVP.x.px);
					yAxis.offset = (rVP.x.px * lVP.y.px - lVP.x.px * rVP.y.px)/(rVP.x.px - lVP.x.px);

					xAxis.slope = Math.tan(Math.atan(yAxis.slope) + Math.PI/2);
					xAxis.offset = bVP.y.px - xAxis.slope * bVP.x.px;

					// Check for parallel lines (division by zero)
					if (Math.abs(xAxis.slope - yAxis.slope) < 0.0001) {
						alert("Unable to match user perspective guides: Lines are parallel");
						return;
					}
					f.x.px = Math.round((yAxis.offset - xAxis.offset)/(xAxis.slope - yAxis.slope));
					f.y.px = Math.round((xAxis.offset * yAxis.slope - yAxis.offset * xAxis.slope)/(yAxis.slope - xAxis.slope));

					//check if f located on [lVP,rVP] segment. 
					//f must be located between lVP and rVP otherwise they're both lVPs or both rVPs which makes no sense.
					var segmentMinX = Math.min(lVP.x.px, rVP.x.px);
					var segmentMaxX = Math.max(lVP.x.px, rVP.x.px);
					var segmentMinY = Math.min(lVP.y.px, rVP.y.px);
					var segmentMaxY = Math.max(lVP.y.px, rVP.y.px);
					var fInvalid = f.x.px>segmentMaxX || f.x.px<segmentMinX || f.y.px>segmentMaxY || f.y.px<segmentMinY;

					if (fInvalid)
					{
						alert("Unable to match user perspective guides");
					}
					else
					{
						// if all is still well and good
						var wellAndGood=true;
						//find r.z
						r.z.rad = Math.atan(yAxis.slope);
						if (rVP.x.px < f.x.px && rVP.y.px > f.y.px){
							r.z.rad = r.z.rad + Math.PI;
						} 
						else if (rVP.x.px < f.x.px && rVP.y.px < f.y.px){
							r.z.rad = r.z.rad - Math.PI;
						}
						r.z.deg = Math.round(deg(r.z.rad));

						// project points a r.z angle back. 
						r$VP.x.px = Math.cos(-r.z.rad) * (rVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (rVP.y.px - f.y.px);
						r$VP.y.px = Math.sin(-r.z.rad) * (rVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (rVP.y.px - f.y.px);					

						b$VP.x.px = Math.cos(-r.z.rad) * (bVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (bVP.y.px - f.y.px);
						b$VP.y.px = Math.sin(-r.z.rad) * (bVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (bVP.y.px - f.y.px);

						l$VP.x.px = Math.cos(-r.z.rad) * (lVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (lVP.y.px - f.y.px);
						l$VP.y.px = Math.sin(-r.z.rad) * (lVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (lVP.y.px - f.y.px);
					
						// distance values
						r$VP.d.px = r$VP.x.px;
						b$VP.d.px = b$VP.y.px;
						l$VP.d.px = l$VP.x.px;

						// fov
						getCanvas();
						calculateCanvasUnit();

						radius.px = Math.sqrt(Math.abs(l$VP.d.px * r$VP.d.px));
						// Check for division by zero
						if (canvasUnit == 0 || Math.abs(canvasUnit) < 0.0001) {
							canvasUnit = 1; // Fallback to prevent crash
						}
						radius.canvasUnit = radius.px/canvasUnit;

						fov.rad = 2 * Math.atan(1/radius.canvasUnit);
						fov.deg = Math.round(deg(fov.rad));

						r.y.rad = Math.atan(l$VP.d.px/radius.px)+Math.PI/2;
						r.y.deg = Math.round(deg(r.y.rad));

						r.x.rad = Math.atan(b$VP.d.px/radius.px);
						r.x.deg = Math.round(deg(r.x.rad));
					}

					break;
				}
				case 'left':
				{
					vpCycle='left';
					// fetch all points coordinates
					bVPcoordinates = findPoint(bVPValid, bVPPathName);
					lVPcoordinates = findPoint(lVPValid, lVPPathName);
					tVPcoordinates = findPoint(tVPValid, tVPPathName);
					
					bVP.x.px= bVPcoordinates[0];
					bVP.y.px= bVPcoordinates[1];

					lVP.x.px= lVPcoordinates[0];
					lVP.y.px= lVPcoordinates[1];

					tVP.x.px= tVPcoordinates[0];
					tVP.y.px= tVPcoordinates[1];

					//find f coordinates
					//is located at the intersecting between line (tVP-bVP) and line perpendicular to (tVP-bVP) crossing lVP (x and y Axis).
					var xAxis={};
					var yAxis={};

					// Check for division by zero
					if (Math.abs(tVP.x.px - bVP.x.px) < 0.0001) {
						alert("Unable to match user perspective guides: Top and Bottom vanishing points have same x-coordinate");
						return;
					}
					xAxis.slope = (tVP.y.px - bVP.y.px)/(tVP.x.px-bVP.x.px);
					xAxis.offset = (tVP.x.px * bVP.y.px - bVP.x.px * tVP.y.px)/(tVP.x.px - bVP.x.px);

					yAxis.slope = Math.tan(Math.atan(xAxis.slope) + Math.PI/2);
					yAxis.offset = lVP.y.px - yAxis.slope * lVP.x.px;

					// Check for parallel lines (division by zero)
					if (Math.abs(xAxis.slope - yAxis.slope) < 0.0001) {
						alert("Unable to match user perspective guides: Lines are parallel");
						return;
					}
					f.x.px = Math.round((yAxis.offset - xAxis.offset)/(xAxis.slope - yAxis.slope));
					f.y.px = Math.round((xAxis.offset * yAxis.slope - yAxis.offset * xAxis.slope)/(yAxis.slope - xAxis.slope));
					
					//check if f located on [tVP,bVP] segment. 
					//f must be located between tVP and bVP otherwise they're both tVPs or both bVPs which makes no sense.
					var segmentMinX = Math.min(tVP.x.px, bVP.x.px);
					var segmentMaxX = Math.max(tVP.x.px, bVP.x.px);
					var segmentMinY = Math.min(tVP.y.px, bVP.y.px);
					var segmentMaxY = Math.max(tVP.y.px, bVP.y.px);
					var fInvalid = f.x.px>segmentMaxX || f.x.px<segmentMinX || f.y.px>segmentMaxY || f.y.px<segmentMinY;
					
					if (fInvalid)
					{
						alert("Unable to match user perspective guides");
					}
					else
					{
						// if all is still well and good
						var wellAndGood=true;
						//find r.z
						r.z.rad = Math.atan(yAxis.slope);
						if (lVP.x.px > f.x.px && lVP.y.px < f.y.px){
							r.z.rad = r.z.rad + Math.PI;
						} 
						else if (lVP.x.px > f.x.px && lVP.y.px > f.y.px){
							r.z.rad = r.z.rad - Math.PI;
						}
						r.z.deg = Math.round(deg(r.z.rad));

						// project points a r.z angle back. 
						b$VP.x.px = Math.cos(-r.z.rad) * (bVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (bVP.y.px - f.y.px);
						b$VP.y.px = Math.sin(-r.z.rad) * (bVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (bVP.y.px - f.y.px);

						l$VP.x.px = Math.cos(-r.z.rad) * (lVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (lVP.y.px - f.y.px);
						l$VP.y.px = Math.sin(-r.z.rad) * (lVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (lVP.y.px - f.y.px);		
					
						t$VP.x.px = Math.cos(-r.z.rad) * (tVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (tVP.y.px - f.y.px);
						t$VP.y.px = Math.sin(-r.z.rad) * (tVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (tVP.y.px - f.y.px);
						
						// distance values
						b$VP.d.px = b$VP.y.px;
						l$VP.d.px = l$VP.x.px;
						t$VP.d.px = t$VP.y.px;

						// fov
						getCanvas();
						calculateCanvasUnit();

						radius.px = Math.sqrt(Math.abs(t$VP.d.px * b$VP.d.px));
						// Check for division by zero
						if (canvasUnit == 0 || Math.abs(canvasUnit) < 0.0001) {
							canvasUnit = 1; // Fallback to prevent crash
						}
						radius.canvasUnit = radius.px/canvasUnit;

						fov.rad = 2 * Math.atan(1/radius.canvasUnit);
						fov.deg = Math.round(deg(fov.rad));

						// rx, ry
						r.y.rad = Math.atan(l$VP.d.px/radius.px)+Math.PI/2;
						r.y.deg = Math.round(deg(r.y.rad));

						r.x.rad = Math.atan(t$VP.d.px/radius.px)+Math.PI/2;
						r.x.deg = Math.round(deg(r.x.rad));
					}

					break;
				}
			}

			if(wellAndGood)
			{
				// pack and send values.
				varArray = [f.x.px, f.y.px, fov.deg, r.x.deg, r.y.deg, r.z.deg, fov.axis, canvas.h, canvas.w, vpCycle];
				sendVarArray.data = varArray;
				sendVarArray.dispatch();

				//construct grid
				try { deleteGrid(); }
				catch (e){}
				construct();	
				}
			}
	}

// GRAB
	function grabInit()
	{
		try { app.activeDocument.pathItems.getByName(grabPathName).remove();}
		catch (e){}
		//Get point infos from existing pathItem in document.
		focusPointInfo = app.activeDocument.pathItems.getByName(pathName).subPathItems[0].pathPoints[0].anchor;
		leftPointInfo = app.activeDocument.pathItems.getByName(pathName).subPathItems[1].pathPoints[0].anchor;
		topPointInfo = app.activeDocument.pathItems.getByName(pathName).subPathItems[2].pathPoints[0].anchor;
		rightPointInfo = app.activeDocument.pathItems.getByName(pathName).subPathItems[3].pathPoints[0].anchor;
		bottomPointInfo = app.activeDocument.pathItems.getByName(pathName).subPathItems[4].pathPoints[0].anchor;

		//create subPaths with those infos
		// Focus PathPoint and SubPath Info.
		function setSimplePointInfo(point,x,y) 
		{
			point.kind = PointKind.CORNERPOINT;
			point.anchor = [x,y];
			point.leftDirection= point.anchor;
			point.rightDirection=point.anchor;
		}
		function setSinglePointSubPathInfo(subPath, point)
		{
			subPath.closed = false;
	   		subPath.operation = ShapeOperation.SHAPEADD;
	    	subPath.entireSubPath = [point];
		}

	    focusPoint = new PathPointInfo;
	    var focusPointSubPath = new SubPathInfo();
	    setSimplePointInfo(focusPoint, focusPointInfo[0], focusPointInfo[1]);
	    setSinglePointSubPathInfo(focusPointSubPath, focusPoint);

	    //Left PathPoint & SubPath Info
		leftPoint = new PathPointInfo;
		var leftPointSubPath = new SubPathInfo();
		setSimplePointInfo(leftPoint, leftPointInfo[0], leftPointInfo[1]);
	    setSinglePointSubPathInfo(leftPointSubPath, leftPoint);

	    topPoint = new PathPointInfo;
	   	var topPointSubPath = new SubPathInfo();
		setSimplePointInfo(topPoint, topPointInfo[0], topPointInfo[1]);
	    setSinglePointSubPathInfo(topPointSubPath, topPoint);

	   	rightPoint = new PathPointInfo;
	   	var rightPointSubPath = new SubPathInfo();
		setSimplePointInfo(rightPoint, rightPointInfo[0], rightPointInfo[1]);
	    setSinglePointSubPathInfo(rightPointSubPath, rightPoint);

	    bottomPoint = new PathPointInfo;
	   	var bottomPointSubPath = new SubPathInfo();
		setSimplePointInfo(bottomPoint, bottomPointInfo[0], bottomPointInfo[1]);
	    setSinglePointSubPathInfo(bottomPointSubPath, bottomPoint);

		var vpArray = [focusPointSubPath, leftPointSubPath, topPointSubPath, rightPointSubPath, bottomPointSubPath];

		var grabPathItem = app.activeDocument.pathItems.add(grabPathName, vpArray);

		setTool('penTool');
	}

	function grab()
	{
		//store new points location after user input.
		var $focusPointInfo = app.activeDocument.pathItems.getByName(grabPathName).subPathItems[0].pathPoints[0].anchor;
		var $leftPointInfo = app.activeDocument.pathItems.getByName(grabPathName).subPathItems[1].pathPoints[0].anchor;
		var $topPointInfo = app.activeDocument.pathItems.getByName(grabPathName).subPathItems[2].pathPoints[0].anchor;
		var $rightPointInfo = app.activeDocument.pathItems.getByName(grabPathName).subPathItems[3].pathPoints[0].anchor;
		var $bottomPointInfo = app.activeDocument.pathItems.getByName(grabPathName).subPathItems[4].pathPoints[0].anchor;
		
		//check which point(s) have moved. 
		pointHasMoved = function (oldPt, newPt)
		{
			if (newPt[0]==oldPt[0] && newPt[1]==oldPt[1])
			{
				var HasMoved=false;
			} 
			else
			{
				var HasMoved=true;
			}
			return HasMoved;
		}
		var focusPointHasMoved = pointHasMoved(focusPointInfo, $focusPointInfo);
		var leftPointHasMoved = pointHasMoved(leftPointInfo, $leftPointInfo);
		var topPointHasMoved = pointHasMoved(topPointInfo, $topPointInfo);
		var rightPointHasMoved = pointHasMoved(rightPointInfo, $rightPointInfo);
		var bottomPointHasMoved = pointHasMoved(bottomPointInfo, $bottomPointInfo);

		hasMovedInfo=[focusPointHasMoved, leftPointHasMoved, topPointHasMoved, rightPointHasMoved, bottomPointHasMoved];
		
		//filter out any point that hasn't moved from the array.
		var pointsThatMoved = [];
		for (var i = 0 ; i<hasMovedInfo.length ; i++)
		{
			if (hasMovedInfo[i])
			{
				pointsThatMoved.push(hasMovedInfo[i]);
			}
		}

		// Calculate new values if exactly one point has moved. Quits if no point moved. alert error else.
		if (pointsThatMoved.length !==1 && pointsThatMoved.length !==0)
		{
			alert('Grab one point at a time');
			sendGrabExit.data=false;
			sendGrabExit.dispatch();
			app.activeDocument.pathItems.getByName(grabPathName).remove();
			grabInit();
		} 
		else if (pointsThatMoved.length == 0) 
		{
			sendGrabExit.data=true;
			sendGrabExit.dispatch();
			app.activeDocument.pathItems.getByName(grabPathName).remove();
		} 
		else if (pointsThatMoved.length == 1)
		{
			var pointThatMoved=pointsThatMoved[0];

			//r.x, r,y, r.z, f.x, f.y etc are values from last time grid was constructed (so, up to date values);
			//only radiusUnit missing for some reason
			radius.canvasUnit= 1/(Math.tan((1/2)*fov.rad));
			radiusUnit = radius.canvasUnit * canvasUnit;
			r.z.rad = rad(r.z.deg);

			if (focusPointHasMoved)
			{
				f.x.px=$focusPointInfo[0];
				f.y.px=$focusPointInfo[1];
			}
			else if (leftPointHasMoved)
			{
				lVP.x.px= $leftPointInfo[0];
				lVP.y.px= $leftPointInfo[1];

				//Sanitize $lVP ; rotate back a r.z angle back and coordinate system of origin focusPoint.
				//Use intermediate variables to store info about our projected l$VP location.
				l$VP.x.px = Math.cos(-r.z.rad) * (lVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (lVP.y.px - f.y.px);
				l$VP.y.px = Math.sin(-r.z.rad) * (lVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (lVP.y.px - f.y.px);

				//find distance to focusPoint
				l$VP.d.px = Math.sign(l$VP.x.px) * Math.sqrt(Math.pow(l$VP.x.px,2) + Math.pow(l$VP.y.px,2));
				l$VP.d.radiusUnit = l$VP.d.px/radiusUnit;

				//Find r.z
				r$.z.rad = Math.asin(l$VP.y.px/l$VP.d.px);

				r.z.rad = r.z.rad + r$.z.rad;

				while (r.z.rad > Math.PI || r.z.rad < -Math.PI)
				{
					if (r.z.rad>Math.PI)
					{
						r.z.rad = r.z.rad - 2 * Math.PI;
					}
					if (r.z.rad<-Math.PI)
					{
						r.z.rad = r.z.rad + 2 * Math.PI;
					}
				}

				r.z.deg = Math.round(deg(r.z.rad));

				//Find r.y
				r.y.rad = Math.atan(l$VP.d.radiusUnit) + Math.PI/2;
				r.y.deg = deg(r.y.rad);

				//r.x unchanged
			} 
			else if (topPointHasMoved) 
			{
				tVP.x.px= $topPointInfo[0];
				tVP.y.px= $topPointInfo[1];

				//Sanitize a r.z angle back, coordinate system origin focusPoint, unit px.
				t$VP.x.px = Math.cos(-r.z.rad) * (tVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (tVP.y.px - f.y.px);
				t$VP.y.px = Math.sin(-r.z.rad) * (tVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (tVP.y.px - f.y.px);

				//distance to focus point
				t$VP.d.px = Math.sign(t$VP.y.px) * Math.sqrt(Math.pow(t$VP.x.px,2)+ Math.pow(t$VP.y.px,2));
				t$VP.d.radiusUnit = t$VP.d.px/radiusUnit;

				//Find r.z
				// acos returns a value between 0 and 90 and we need to cover -90/90 so we use sgn of x.
				// Beyond 90 and below -90 ; top point flips and becomes bottom point so we just flip the sgn to get the angle to bottom point instead.
				if (t$VP.y.px<0)
				{
					r$.z.rad = Math.sign(t$VP.x.px) * Math.acos(t$VP.y.px/t$VP.d.px);
				}
				else if (t$VP.y.px>=0)
				{
					r$.z.rad = -Math.sign(t$VP.x.px) * Math.acos(t$VP.y.px/t$VP.d.px);
				}

				r.z.rad = r.z.rad + r$.z.rad;
				//modulo 2 PI to stay within -180/180 range.
				while (r.z.rad > Math.PI || r.z.rad < -Math.PI)
				{
					if (r.z.rad>Math.PI)
					{
						r.z.rad = r.z.rad - 2 * Math.PI;
					}
					if (r.z.rad<-Math.PI)
					{
						r.z.rad = r.z.rad + 2 * Math.PI;
					}
				}

				r.z.deg = Math.round(deg(r.z.rad));

				//Find r.x
				r.x.rad = Math.atan(t$VP.d.radiusUnit) + Math.PI/2;
				r.x.deg = deg(r.x.rad);

				//r.y unchanged
			} 
			else if (rightPointHasMoved) 
			{
				rVP.x.px = $rightPointInfo[0];
				rVP.y.px = $rightPointInfo[1];

				//Sanitize a r.z angle back, coordinate system origin focusPoint, unit px.
				r$VP.x.px = Math.cos(-r.z.rad) * (rVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (rVP.y.px - f.y.px);
				r$VP.y.px = Math.sin(-r.z.rad) * (rVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (rVP.y.px - f.y.px);

				//distance to focus point
				r$VP.d.px = Math.sign(r$VP.x.px) * Math.sqrt(Math.pow(r$VP.x.px,2)+ Math.pow(r$VP.y.px,2));
				r$VP.d.radiusUnit = r$VP.d.px/radiusUnit;

				//Find r.z
				//domain of asin is -90,90 ; we fine
				r$.z.rad = Math.asin(r$VP.y.px/r$VP.d.px);

				r.z.rad = r.z.rad + r$.z.rad;

				while (r.z.rad > Math.PI || r.z.rad < -Math.PI)
				{
					if (r.z.rad>Math.PI)
					{
						r.z.rad = r.z.rad - 2 * Math.PI;
					}
					if (r.z.rad<-Math.PI)
					{
						r.z.rad = r.z.rad + 2 * Math.PI;
					}
				}

				r.z.deg = Math.round(deg(r.z.rad));

				//Find r.y
				r.y.rad = Math.atan(r$VP.d.radiusUnit);
				r.y.deg = Math.round(deg(r.y.rad));

				//r.x unchanged
			}
			else if (bottomPointHasMoved) 
			{
				bVP.x.px = $bottomPointInfo[0];
				bVP.y.px = $bottomPointInfo[1];

				//Sanitize a r.z angle back, coordinate system origin focusPoint, unit px.
				b$VP.x.px = Math.cos(-r.z.rad) * (bVP.x.px - f.x.px) - Math.sin(-r.z.rad) * (bVP.y.px - f.y.px);
				b$VP.y.px = Math.sin(-r.z.rad) * (bVP.x.px - f.x.px) + Math.cos(-r.z.rad) * (bVP.y.px - f.y.px);

				// distance to focus point
				b$VP.d.px = Math.sign(b$VP.y.px) * Math.sqrt(Math.pow(b$VP.x.px,2)+ Math.pow(b$VP.y.px,2));
				b$VP.d.radiusUnit = b$VP.d.px/radiusUnit;

				// Find r.z
				// domain of acos is 0,180 (all positives), so we need to account for it , we need range -90,90
				if (b$VP.y.px<0)
				{
					r$.z.rad = Math.sign(b$VP.x.px) * Math.acos(b$VP.y.px/b$VP.d.px);
				} else if (b$VP.y.px>=0)
				{
					r$.z.rad = -Math.sign(b$VP.x.px) * Math.acos(b$VP.y.px/b$VP.d.px);
				}
				
				r.z.rad =r.z.rad + r$.z.rad;
				
				while (r.z.rad > Math.PI || r.z.rad < -Math.PI)
				{
					if (r.z.rad>Math.PI)
					{
						r.z.rad = r.z.rad - 2 * Math.PI;
					}
					if (r.z.rad<-Math.PI)
					{
						r.z.rad = r.z.rad + 2 * Math.PI;
					}
				}
				r.z.deg = Math.round(deg(r.z.rad));

				//Find r.x
				r.x.rad = Math.atan(b$VP.d.radiusUnit);
				r.x.deg = Math.round(deg(r.x.rad));

				//r.y unchanged
			}

			varArray = [f.x.px, f.y.px, fov.deg, r.x.deg, r.y.deg, r.z.deg, fov.axis, canvas.h, canvas.w];

			sendVarArray.data = varArray;
			sendVarArray.dispatch();
			
			update();
			app.activeDocument.pathItems.getByName(grabPathName).remove();
			sendGrabExit.data=true;
			sendGrabExit.dispatch();
		}
	}

//INSPECT
	function inspect()
	{
	}