/*
 * UI.js — Generic UI behaviour and event-handler setup.
 *
 * Owns: all input/button styling listeners, scrubbing (via numInput),
 *       theme setup, flyout menu handler, VP-match button wiring,
 *       and GridzUI.init() which must be called once on load.
 *
 * Depends on: csInterface (global, set by controller.js),
 *             numInput (numInput.js), themeManager (themeManager.js),
 *             flyoutXML (declared below).
 */

	/* ----------------------------------------------------------------
	VARIABLES
	------------------------------------------------------------------*/
	var mouseIsDown=false;
	var perspMatchBtnClicked=false;

	var flyoutXML = '\
		<Menu>\
			<MenuItem Id="108Rays" Label="Denser" Enabled="true" Checked="false"/>\
			<MenuItem Id="72Rays" Label="Dense" Enabled="true" Checked="true"/>\
			<MenuItem Id="48Rays" Label="Light" Enabled="true" Checked="false"/>\
			<MenuItem Id="32Rays" Label="Lighter" Enabled="true" Checked="false"/>\
			<MenuItem Label="---" />\
			<MenuItem Id="more" Label="More Products" Enabled="true" Checked="false" />\
			<MenuItem Label="---" />\
			<MenuItem Id="version" Label="Version : 1.0" Enabled="false" Checked="false" />\
		</Menu>\
	';

	var LVPBtnString = '<button id="LVP" class="submitSwitch vpMatch tooltip">Left Vanishing Point<span class="tooltiptext">Input either a 1 point pathItem or a pair of 2 points pathItems</span></button>';
	var TVPBtnString = '<button id="TVP" class="submitSwitch vpMatch tooltip">Top Vanishing Point<span class="tooltiptext">Input either a 1 point pathItem or a pair of 2 points pathItems</span></button>';
	var RVPBtnString = '<button id="RVP" class="submitSwitch vpMatch tooltip">Right Vanishing Point<span class="tooltiptext">Input either a 1 point pathItem or a pair of 2 points pathItems</span></button>';

	var LVPClearString = '<button id="LVPclear" class="ml2 clear triggerBtn tltooltip"><span class="tooltiptext">Clears pathItem</span></button>';
	var TVPClearString = '<button id="TVPclear" class="ml2 clear triggerBtn tltooltip"><span class="tooltiptext">Clears pathItem</span></button>';
	var RVPClearString = '<button id="RVPclear" class="ml2 clear triggerBtn tltooltip"><span class="tooltiptext">Clears pathItem</span></button>';

	var storedVisibilityState;
	/* ----------------------------------------------------------------
	FUNCTIONS
	------------------------------------------------------------------*/
	mouseIsUpTracker = function() {
		document.addEventListener('mouseup', event => {
			mouseIsDown=false;
		})
	}

	topnavEventHandler = function() {
		document.querySelectorAll('.topnav').forEach(item => {
			item.addEventListener('click', event => {

				item.target=item.getAttribute('target');
				document.querySelectorAll('.tab').forEach(tab => {
					if (!tab.classList.contains('hidden')) {
						tab.classList.add('hidden');
					}
				})

				if(document.getElementById(item.target)) {
					document.getElementById(item.target).classList.remove('hidden');
				}
				
				document.querySelectorAll('.topnav').forEach(topNavItem => {
					topNavItem.classList.remove('active');
				})
				item.classList.add('active');
			})
		})
	}

	inputsEventHandler = function() {
		document.querySelectorAll('input').forEach(item => {
			item.addEventListener('mouseover', event=> {
				item.classList.add('hover');
			})
			item.addEventListener('mouseout', event=> {
				item.classList.remove('hover');
			})
			item.addEventListener('focus', event=> {
				item.classList.add('focus');
			})
			item.addEventListener('focusout', event=> {
				item.classList.remove('focus');
			})
		})
	}

	buttonsEventHandler = function() {
		document.querySelectorAll('button').forEach(item => {
		    item.addEventListener('mouseover', event=> {
		    	item.classList.add('hover');
		    })
		    item.addEventListener('mouseout', event=> {
		    	item.classList.remove('hover');
		    	item.classList.remove('hideTooltip');
		    })
		    item.addEventListener('click', event=> {
		    	item.classList.add('hideTooltip');
		    })
		})
	}

	triggerButtonsEventHandler = function() {
		document.querySelectorAll('.triggerBtn').forEach(item => {
			item.addEventListener('mousedown', event=> {
		    	item.classList.add('active');
		    })
		    document.addEventListener('mouseup', event=> {
		    	item.classList.remove('active');
		    })
		})	
	}
		
	switchEventHandler = function() {
		document.querySelectorAll('.switch').forEach(item => {
			item.addEventListener('click', event => {
				if (!item.classList.contains('active')) {
					item.classList.add('active');
				} else 
				if (item.classList.contains('active')) {
					item.classList.remove('active');
				}
		    })
		})
	}

	switch3EventHandler = function() {
		document.querySelectorAll('.switch3').forEach(item => {
			item.addEventListener('click', event => {
				if (item.classList.contains('a')) {
					item.classList.remove('a');
					item.classList.add('b');
				} else
				if (item.classList.contains('b')) {
					item.classList.remove('b');
					item.classList.add('c');
				} else
				if (item.classList.contains('c')) {
					item.classList.remove('c');
					item.classList.add('a');
				}
		    })
		})	
	}
		
	switch4EventHandler = function() {
		document.querySelectorAll('.switch4').forEach(item => {
			item.addEventListener('click', event => {
				if (item.classList.contains('a')) {
					item.classList.remove('a');
					item.classList.add('b');
				} else
				if (item.classList.contains('b')) {
					item.classList.remove('b');
					item.classList.add('c');
				} else
				if (item.classList.contains('c')) {
					item.classList.remove('c');
					item.classList.add('d');
				} else
				if (item.classList.contains('d')) {
					item.classList.remove('d');
					item.classList.add('a');
				}
		    })
		})
	}

	lockButtonsEventHandler = function() {
		document.querySelectorAll('.lock').forEach(item => {
			item.addEventListener('mousedown', event => {
				mouseIsDown= true;

				item.target=item.getAttribute('target').split(" ");
				item.target.forEach(target => {
					document.getElementById(target).disabled=!document.getElementById(target).disabled;
					if(document.getElementById(target).classList.contains('disabled')) {
						document.getElementById(target).classList.remove('disabled');
					} else {
						document.getElementById(target).classList.add('disabled');
					}
				})

				if (!item.classList.contains('active')) {
						item.classList.add('active');
					} else {
						item.classList.remove('active');
					}
			})

			item.addEventListener('mouseover', event => {
				if (mouseIsDown) {

					item.target=item.getAttribute('target').split(" ");
					item.target.forEach(target => {
						document.getElementById(target).disabled=!document.getElementById(target).disabled;
						if(document.getElementById(target).classList.contains('disabled')) {
							document.getElementById(target).classList.remove('disabled');
						} else {
							document.getElementById(target).classList.add('disabled');
						}
					})
					if (!item.classList.contains('active')) {
						item.classList.add('active');
					} else {
						item.classList.remove('active');
					}
				}
			})
		})
	}

	submitButtonsEventHandler = function() {
		document.querySelectorAll('.submit').forEach(item => {
			item.addEventListener('mousedown', event=> {
				item.classList.add('active');
			})
			document.addEventListener('mouseup', event=> {
				item.classList.remove('active');
			})
		})	
	}

	flyoutMenuClickedHandler = function(event) {
		var csInterface = new CSInterface();
		switch (event.data.menuId) {
			case 'more':
				csInterface.openURLInDefaultBrowser('https://gumroad.com/guillaumekuc');
				break;
			case 'patreon' :
				csInterface.openURLInDefaultBrowser('https://patreon.com/guillaumekuc');
				break;
			case '108Rays':
				var flyoutXML = '\
					<Menu>\
						<MenuItem Id="108Rays" Label="Denser" Enabled="true" Checked="true"/>\
						<MenuItem Id="72Rays" Label="Dense" Enabled="true" Checked="false"/>\
						<MenuItem Id="48Rays" Label="Light" Enabled="true" Checked="false"/>\
						<MenuItem Id="32Rays" Label="Lighter" Enabled="true" Checked="false"/>\
						<MenuItem Label="---" />\
						<MenuItem Id="more" Label="More Products" Enabled="true" Checked="false" />\
						<MenuItem Label="---" />\
						<MenuItem Id="version" Label="Version : 1.0" Enabled="false" Checked="false" />\
					</Menu>\
					';
				csInterface.setPanelFlyoutMenu(flyoutXML);
				csInterface.evalScript('Gridz.setRayCount(108)');
				syncVars();
				csInterface.evalScript('Gridz.update()');
				break;
			case '72Rays':
				var flyoutXML = '\
					<Menu>\
						<MenuItem Id="108Rays" Label="Denser" Enabled="true" Checked="false"/>\
						<MenuItem Id="72Rays" Label="Dense" Enabled="true" Checked="true"/>\
						<MenuItem Id="48Rays" Label="Light" Enabled="true" Checked="false"/>\
						<MenuItem Id="32Rays" Label="Lighter" Enabled="true" Checked="false"/>\
						<MenuItem Label="---" />\
						<MenuItem Id="more" Label="More Products" Enabled="true" Checked="false" />\
						<MenuItem Label="---" />\
						<MenuItem Id="version" Label="Version : 1.0" Enabled="false" Checked="false" />\
					</Menu>\
					';
				csInterface.setPanelFlyoutMenu(flyoutXML);
				csInterface.evalScript('Gridz.setRayCount(72)');
				syncVars();
				csInterface.evalScript('Gridz.update()');
				break;
			case '48Rays':
				var flyoutXML = '\
					<Menu>\
						<MenuItem Id="108Rays" Label="Denser" Enabled="true" Checked="false"/>\
						<MenuItem Id="72Rays" Label="Dense" Enabled="true" Checked="false"/>\
						<MenuItem Id="48Rays" Label="Light" Enabled="true" Checked="true"/>\
						<MenuItem Id="32Rays" Label="Lighter" Enabled="true" Checked="false"/>\
						<MenuItem Label="---" />\
						<MenuItem Id="more" Label="More Products" Enabled="true" Checked="false" />\
						<MenuItem Label="---" />\
						<MenuItem Id="version" Label="Version : 1.0" Enabled="false" Checked="false" />\
					</Menu>\
					';
				csInterface.setPanelFlyoutMenu(flyoutXML);
				csInterface.evalScript('Gridz.setRayCount(48)');
				syncVars();
				csInterface.evalScript('Gridz.update()');
				break;
			case '32Rays':
				var flyoutXML = '\
					<Menu>\
						<MenuItem Id="108Rays" Label="Denser" Enabled="true" Checked="false"/>\
						<MenuItem Id="72Rays" Label="Dense" Enabled="true" Checked="false"/>\
						<MenuItem Id="48Rays" Label="Light" Enabled="true" Checked="false"/>\
						<MenuItem Id="32Rays" Label="Lighter" Enabled="true" Checked="true"/>\
						<MenuItem Label="---" />\
						<MenuItem Id="more" Label="More Products" Enabled="true" Checked="false" />\
						<MenuItem Label="---" />\
						<MenuItem Id="version" Label="Version : 1.0" Enabled="false" Checked="false" />\
					</Menu>\
					';
				csInterface.setPanelFlyoutMenu(flyoutXML);
				csInterface.evalScript('Gridz.setRayCount(32)');
				syncVars();
				csInterface.evalScript('Gridz.update()');
				break;
		}
	}

	returnAllowedChars = function(item) {
		const PIXEL_INPUT_CHARS = /[0-9/+/\-/%/p/x/ ]+/;
		const ANGLE_INPUT_CHARS = /[0-9/+/\-/°/r/a/d/ /\.]+/;
		const MILLIMETRE_INPUT_CHARS = /[0-9/+/\-/m/ ]+/;
		if (item.unit == ' px') {
			return PIXEL_INPUT_CHARS;
		}
		if (item.unit == '°') {
			return ANGLE_INPUT_CHARS;
		}
		if (item.unit == ' mm') {
			return MILLIMETRE_INPUT_CHARS;
		}
	}

	interpretValue = function(item) {
		const DIGITS_ONLY = /^[0-9]+$/;
		const PERCENT_VALUE = /^[-\+]*[0-9]+[ ]?%$/;
		const PIXEL_VALUE = /^[-\+]*[0-9]+[ ]?px?$/;
		const RADIAN_VALUE = /^[-\+]*[0-9]+\.?[0-9]*[ ]?rad$/;
		const WHOLE_DEGREE_VALUE = /^[-\+]*[0-9]*[ ]?°?$/;
		const MILLIMETRE_VALUE = /^[-\+]*[0-9]*,?[0-9]*[ ]?mm?$/;
		const DECIMAL_DEGREE_VALUE = /^[-\+]*[0-9]*\.?[0-9]*[ ]?°?$/;
		//if item.value is only numbers
		if (DIGITS_ONLY.test(item.value)) {
			item.value=parseInt(item.value) + item.unit;
		} else if (item.id == 'fx') {
			if (PERCENT_VALUE.test(item.value)) {
				item.value= Math.round(parseInt(item.value)/100 * canvas.w) + item.unit;
			}
			if (PIXEL_VALUE.test(item.value)) {
				item.value=parseInt(item.value) + item.unit;
			} else {
				item.value= 0 +item.unit
			}
		} else if (item.id == 'fy') {
			if (PERCENT_VALUE.test(item.value)) {
				item.value= Math.round(parseInt(item.value)/100 * canvas.h) + item.unit;
			}
			if (PIXEL_VALUE.test(item.value)) {
				item.value=parseInt(item.value) + item.unit;
			} else {
				item.value=0 + item.unit;
			}
		} else if (item.id == 'fov') {
			if (RADIAN_VALUE.test(item.value)) {
				item.value=deg(parseFloat(item.value)) + item.unit;
				document.querySelector('#fov').dispatchEvent(new Event('change'));
			} else if (WHOLE_DEGREE_VALUE.test(item.value)) {
				item.value=parseInt(item.value) + item.unit;
			} else {
				item.value=90 + item.unit;
				item.dispatchEvent(new Event('change'));
			}
		} else if (item.id == 'fLength') {
			if (MILLIMETRE_VALUE.test(item.value)) {
				item.value=parseInt(item.value) + item.unit;

			} else {
				document.querySelector('#fov').value=90 + document.querySelector('#fov').unit;
				document.querySelector('#fov').dispatchEvent(new Event('change'));
			}
		} else if (item.id == 'rx' || item.id == 'ry' || item.id == 'rz') {
			if (DECIMAL_DEGREE_VALUE.test(item.value)) {
				item.value=parseInt(item.value) + item.unit;
			} else if (RADIAN_VALUE.test(item.value)) {
				var itemNewValue = deg(parseFloat(item.value));
				if (itemNewValue>item.max) {
					item.value=item.max + item.unit;
				} else if (itemNewValue <item.min) {
					item.value=item.min + item.unit;
				} else {
					item.value=itemNewValue + item.unit;
				}	
			} else {
				item.value=0 + item.unit;
			}
		}

		item.value=parseInt(item.value) + item.unit;
	}

	vpMatchToButton = function() {
		document.querySelectorAll('.vpMatch').forEach(item => {
		    item.addEventListener('mouseover', event=> {
		    	item.classList.add('hover');
		    })
		    
		    item.addEventListener('mouseout', event=> {
		    	item.classList.remove('hover');
		    })

		    item.addEventListener('click', e => {
				perspMatchBtnClicked=true;
				if (!item.classList.contains('active')) {
					var vpMatchArray = document.querySelectorAll('.vpMatch');
					//if doesn't contain active and none else contains active : store tool.
					if (   !vpMatchArray[0].classList.contains('active') 
					 	&& !vpMatchArray[1].classList.contains('active')
						&& !vpMatchArray[2].classList.contains('active')) {
						csInterface.evalScript('Gridz.storeTool()')
						debug('current tool stored');
						csInterface.evalScript("Gridz.selectTool('penTool')");
						debug("current tool set to 'penTool'");
						document.querySelector('#visibility').classList.add('active');
					}

					document.querySelectorAll('.vpMatch').forEach(item => {
						item.classList.remove('active');
					})
					item.classList.add('active');
				} else if (item.classList.contains('active')) {
					item.classList.remove('active');
					csInterface.evalScript('Gridz.restoreTool()')
					debug('user tool restored');
				}

				vpMatch();
			})
		})

		document.querySelectorAll('.clear').forEach(item => {
		    item.addEventListener('mouseover', event=> {
		    	item.classList.add('hover');
		    })
		    item.addEventListener('mouseout', event=> {
		    	item.classList.remove('hover');
		    })

		    item.addEventListener('click', event => {
		    	clearVPMatch(item);
		    })
		})
	}
		
	initMatchButtons = function() {
		document.querySelector('#firstSlot').innerHTML = LVPBtnString;
		document.querySelector('#secondSlot').innerHTML = TVPBtnString;
		document.querySelector('#thirdSlot').innerHTML = RVPBtnString;

		document.querySelector('#firstSlotClear').innerHTML = LVPClearString;
		document.querySelector('#secondSlotClear').innerHTML = TVPClearString;
		document.querySelector('#thirdSlotClear').innerHTML = RVPClearString;	
	}

	settingBtnEventHandler = function() {
		document.querySelector('#settingsBtn').addEventListener('click', e => {
			csInterface.evalScript('Gridz.restoreTool()');
			if (storedVisibilityState==false) {
				document.querySelector('#visibility').classList.remove('active');
			} else if (storedVisibilityState==true) {

				document.querySelector('#visibility').classList.add('active');
			}
			//if a Perspective Match Btn was clicked (grid visibility has been previously disabled) and if grid is supposed to be visible
			if (!document.querySelector('#visibility').classList.contains('active') && perspMatchBtnClicked==true) {
				csInterface.evalScript('Gridz.deselectMatchPaths()');
				csInterface.evalScript('Gridz.revealGrid()');
				perspMatchBtnClicked=false;
			} else if (document.querySelector('#visibility').classList.contains('active') && perspMatchBtnClicked==true) {
				csInterface.evalScript('Gridz.deselectMatchPaths()');
				perspMatchBtnClicked=false;
			}
		})
	}

	perspMatchBtnEventHandler = function() {
		document.querySelector('#perspMatchBtn').addEventListener('click', e=> {
			storedVisibilityState = document.querySelector('#visibility').classList.contains('active');

			if (document.querySelector('#LVP').classList.contains('active')) {
				csInterface.evalScript("Gridz.selectMatchPath('lVP')");
				perspMatchBtnClicked=true;
			} else if (document.querySelector('#TVP').classList.contains('active')) {
				csInterface.evalScript("Gridz.selectMatchPath('tVP')");
				perspMatchBtnClicked=true;
			} else if (document.querySelector('#RVP').classList.contains('active')) {
				csInterface.evalScript("Gridz.selectMatchPath('rVP')");
				perspMatchBtnClicked=true;
			} else {

			}
		})
	}

/* ----------------------------------------------------------------
NAMESPACE
------------------------------------------------------------------*/
var GridzUI = {};

GridzUI.init = function() {
	themeManager.init();
	numInput.init();
	csInterface.setPanelFlyoutMenu(flyoutXML);
	csInterface.addEventListener('com.adobe.csxs.events.flyoutMenuClicked', flyoutMenuClickedHandler);
	initMatchButtons();
	mouseIsUpTracker();
	topnavEventHandler();
	inputsEventHandler();
	buttonsEventHandler();
	triggerButtonsEventHandler();
	switchEventHandler();
	switch3EventHandler();
	switch4EventHandler();
	lockButtonsEventHandler();
	vpMatchToButton();
	settingBtnEventHandler();
	perspMatchBtnEventHandler();
}