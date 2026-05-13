	//debug 

	var debugState = false;
	var alertMode =  false;
	var inspectButton = false;
	var persistentState = true;

	//Bridge to Host application. See CSInterface.js
	csInterface= new CSInterface();


	// UI CONTROL

		//Match the Host theme
		themeManager.init();

		//sets the Flyout Menu : contains settings for grid density & external links.
		csInterface.setPanelFlyoutMenu(flyoutXML);
		csInterface.addEventListener("com.adobe.csxs.events.flyoutMenuClicked", flyoutMenuClickedHandler);

		//Fills the empty HTML slots in the Persp. Match tab vpMatch buttons.
		initMatchButtons();

		mouseIsUpTracker();

		//Set-up all the event listeners that govern the UI behaviours.
		numInput.init(); //scrubbing behaviour
		topnavEventHandler(); //only one tab visible at a time
		inputsEventHandler(); //mouseover and focus styling
		buttonsEventHandler();  //mouseover styling
		triggerButtonsEventHandler(); //while mousedown styling
		switchEventHandler(); // make active/inactive
		switch3EventHandler(); // cycle a, b, c in classList
		switch4EventHandler(); // cycle a, b, c, d in classList
		lockButtonsEventHandler(); //locks disable target numInput

		//ID specific buttons
		rotateMatchVPsEventHandler(); //change the content of the Persp. match slots. Change the set of VP used to Persp. match
		settingBtnEventHandler(); //restore user tool and grid visibility when quitting the Persp. match tab.
		perspMatchBtnEventHandler();

	// APP CONTROL

		initDebugMode();
		initPersistent();
		//set-up console.log and alerts, and make panel persistent.

		//INIT & DOC CHANGES

			initGridz(); 
			//set default values if there isn't an existing grid, fetch panel values from the grid and panel state from cookies otherwise.

			csInterface.addEventListener("documentAfterActivate", initGridz); 
			//perform a new check each time user switch document.
			csInterface.addEventListener("documentAfterDeactivate", saveCookies); 
			//save panel state as cookie before switching document.

		//FOV VALUES

			document.querySelector('#fov').addEventListener('change', fovToF) 
			//live conversion of Fov value into fLength value and vice versa.
			document.querySelector('#fLength').addEventListener('change', fToFov)
			document.querySelector('#fovAxis').addEventListener('click', fovAxisHandler); 
			//change the axis used to measure fov against then reconstruct the grid, or if locked, recalculate the fov value to match fovAxis.

		// 3 methods to interact with the grid.
		//Construct (or update) from panel values.
		//Grab a vanishing point (penTool) then update using new coordinates.
		//Persp. match by inputing 3 vanishing points (penTool).

		//GRID CONSTRUCTION

			document.querySelector('#generate').addEventListener('click', generate);

			document.querySelectorAll('.numInput').forEach(item =>
			{
				//construct the grid when user is done either dragging the numInput value or typing it.
				item.addEventListener('fire', update);
			})
			document.querySelector('#rotateVPs').addEventListener('click', update); 
			//construct the grid with new set of vanishing points.

		//PERSPECTIVE MATCH

			vpMatchToButton(); 
			//vpMatch buttons set currentTool to penTool and selects a VP pathItem
			document.querySelector('#match').addEventListener('click', perspMatch); 
			//user need to input 3 VPs, then hostScipt performs calculations and then constructs the grid.

		//GRAB

			document.querySelector('#grabBtn').addEventListener('click', grab); 
			//first click enters grab mode, second click constructs the grid according to user input.
			csInterface.addEventListener('gridzGrab', distantGrab);
			//this event is triggered by a separate jsx script that user can bind to a shortcut

		//UTILITIES

			document.querySelector('#visibility').addEventListener('click', hideRevealGrid);
			csInterface.addEventListener('gridzVisibilityToggle', distantHideRevealGrid);
			//this event is triggered by a separate jsx script that user can bind to a shortcut

			document.querySelector('#delete').addEventListener('click', del);
			document.querySelector('#deleteVPs').addEventListener('click', delVPs);
			
			document.querySelector('.print').addEventListener('click', print); 
			//Print the grid on a new layer at 0.3 opacity with increment name.
			csInterface.addEventListener('gridzPrint', print);

			document.querySelector('#inspect').addEventListener('click', inspect); 
			//Normally hidden button. There for debug purposes.



