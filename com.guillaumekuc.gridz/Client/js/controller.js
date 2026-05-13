/*
 * controller.js — Extension entry point.
 *
 * Owns: csInterface (the CEP bridge, used globally by model.js and UI.js),
 *       debug flags, and top-level event wiring for all app actions.
 *
 * Initialises the UI via GridzUI.init(), then binds document-lifecycle,
 * FOV sync, grid construction, perspective match, grab, and utility events.
 */

	var debugState = false;
	var alertMode =  false;
	var inspectButton = false;
	var persistentState = true;

	// Bridge to Host application. See CSInterface.js
	csInterface = new CSInterface();

	// UI CONTROL — all generic UI setup is delegated to GridzUI (UI.js)
	GridzUI.init();

	// APP CONTROL

		initDebugMode();
		initPersistent();

		//INIT & DOC CHANGES

			initGridz();
			//set default values if there isn't an existing grid, fetch panel values from the grid and panel state from cookies otherwise.

			csInterface.addEventListener("documentAfterActivate", initGridz);
			//perform a new check each time user switch document.
			csInterface.addEventListener("documentAfterDeactivate", saveCookies);
			//save panel state as cookie before switching document.

		//FOV VALUES

			document.querySelector('#fov').addEventListener('change', fovToF);
			//live conversion of Fov value into fLength value and vice versa.
			document.querySelector('#fLength').addEventListener('change', fToFov);
			document.querySelector('#fovAxis').addEventListener('click', fovAxisHandler);
			//change the axis used to measure fov against then reconstruct the grid, or if locked, recalculate the fov value to match fovAxis.

		// 3 methods to interact with the grid:
		// Construct (or update) from panel values.
		// Grab a vanishing point (penTool) then update using new coordinates.
		// Persp. match by inputting 3 vanishing points (penTool).

		//GRID CONSTRUCTION

			document.querySelector('#generate').addEventListener('click', generate);

			document.querySelectorAll('.numInput').forEach(item =>
			{
				//construct the grid when user is done either dragging the numInput value or typing it.
				item.addEventListener('fire', update);
			});
			document.querySelector('#rotateVPs').addEventListener('click', update);
			//construct the grid with new set of vanishing points.

		//PERSPECTIVE MATCH

			document.querySelector('#match').addEventListener('click', perspMatch);
			//user needs to input 3 VPs, then hostScript performs calculations and then constructs the grid.

		//GRAB

			document.querySelector('#grabBtn').addEventListener('click', grab);
			//first click enters grab mode, second click constructs the grid according to user input.
			csInterface.addEventListener('gridzGrab', distantGrab);
			//this event is triggered by a separate jsx script that the user can bind to a shortcut

		//UTILITIES

			document.querySelector('#visibility').addEventListener('click', hideRevealGrid);
			csInterface.addEventListener('gridzVisibilityToggle', distantHideRevealGrid);
			//this event is triggered by a separate jsx script that the user can bind to a shortcut

			document.querySelector('#delete').addEventListener('click', del);
			document.querySelector('#deleteVPs').addEventListener('click', delVPs);

			document.querySelector('.print').addEventListener('click', print);
			csInterface.addEventListener('gridzPrint', print);

			document.querySelector('#inspect').addEventListener('click', inspect);
			//Normally hidden button. There for debug purposes.
