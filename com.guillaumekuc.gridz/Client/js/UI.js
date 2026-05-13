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
	var BVPBtnString = '<button id="BVP" class="submitSwitch vpMatch tooltip">Bottom Vanishing Point<span class="tooltiptext">Input either a 1 point pathItem or a pair of 2 points pathItems</span></button>';

	var LVPClearString = '<button id="LVPclear" class="ml2 clear triggerBtn tltooltip"><span class="tooltiptext">Clears pathItem</span></button>';
	var TVPClearString = '<button id="TVPclear" class="ml2 clear triggerBtn tltooltip"><span class="tooltiptext">Clears pathItem</span></button>';
	var RVPClearString = '<button id="RVPclear" class="ml2 clear triggerBtn tltooltip"><span class="tooltiptext">Clears pathItem</span></button>';
	var BVPClearString = '<button id="BVPclear" class="ml2 clear triggerBtn tltooltip"><span class="tooltiptext">Clears pathItem</span></button>';

	var storedVisibilityState;
	/* ----------------------------------------------------------------
	FUNCTIONS
	------------------------------------------------------------------*/
	mouseIsUpTracker = function()
	{
		document.addEventListener('mouseup', event => 
		{
			mouseIsDown=false;
		})
	}

	topnavEventHandler = function()
	{
		document.querySelectorAll('.topnav').forEach(item =>
		{
			item.addEventListener('click', event => 
			{

				item.target=item.getAttribute('target');
				document.querySelectorAll('.tab').forEach(tab => 
				{
					if (!tab.classList.contains('hidden'))
					{
						tab.classList.add('hidden');
					}
				})

				if(document.getElementById(item.target))
				{
					document.getElementById(item.target).classList.remove('hidden');
				}
				
				document.querySelectorAll('.topnav').forEach(topNavItem =>
				{
					topNavItem.classList.remove('active');
				})
				item.classList.add('active');
			})
		})
	}

	inputsEventHandler = function()
	{
		document.querySelectorAll('input').forEach(item =>
		{
			item.addEventListener('mouseover', event=>
			{
				item.classList.add('hover');
			})
			item.addEventListener('mouseout', event=>
			{
				item.classList.remove('hover');
			})
			item.addEventListener('focus', event=>
			{
				item.classList.add('focus');
			})
			item.addEventListener('focusout', event=>
			{
				item.classList.remove('focus');
			})
		})
	}

	buttonsEventHandler = function()
	{
		document.querySelectorAll('button').forEach(item =>
		{
		    item.addEventListener('mouseover', event=>
		    {
		    	item.classList.add('hover');
		    })
		    item.addEventListener('mouseout', event=>
		    {
		    	item.classList.remove('hover');
		    	item.classList.remove('hideTooltip');
		    })
		    item.addEventListener('click', event=>
		    {
		    	item.classList.add('hideTooltip');
		    })
		})
	}

	triggerButtonsEventHandler = function()
	{
		document.querySelectorAll('.triggerBtn').forEach(item =>
		{
			item.addEventListener('mousedown', event=>
		    {
		    	item.classList.add('active');
		    })
		    document.addEventListener('mouseup', event=>
		    {
		    	item.classList.remove('active');
		    })
		})	
	}
		
	switchEventHandler = function()
	{
		document.querySelectorAll('.switch').forEach(item => 
		{
			item.addEventListener('click', event => 
			{
				if (!item.classList.contains('active'))
				{
					item.classList.add('active');
				} else 
				if (item.classList.contains('active'))
				{
					item.classList.remove('active');
				}
		    })
		})
	}

	switch3EventHandler = function()
	{
		document.querySelectorAll('.switch3').forEach(item => 
		{
			item.addEventListener('click', event => 
			{
				if (item.classList.contains('a'))
				{
					item.classList.remove('a');
					item.classList.add('b');
				} else
				if (item.classList.contains('b'))
				{
					item.classList.remove('b');
					item.classList.add('c');
				} else
				if (item.classList.contains('c'))
				{
					item.classList.remove('c');
					item.classList.add('a');
				}
		    })
		})	
	}
		
	switch4EventHandler = function()
	{
		document.querySelectorAll('.switch4').forEach(item => 
		{
			item.addEventListener('click', event => 
			{
				if (item.classList.contains('a'))
				{
					item.classList.remove('a');
					item.classList.add('b');
				} else
				if (item.classList.contains('b'))
				{
					item.classList.remove('b');
					item.classList.add('c');
				} else
				if (item.classList.contains('c'))
				{
					item.classList.remove('c');
					item.classList.add('d');
				} else
				if (item.classList.contains('d'))
				{
					item.classList.remove('d');
					item.classList.add('a');
				}
		    })
		})
	}

	lockButtonsEventHandler = function() 
	{
		document.querySelectorAll('.lock').forEach(item =>
		{
			item.addEventListener('mousedown', event =>
			{
				mouseIsDown= true;

				item.target=item.getAttribute('target').split(" ");
				item.target.forEach(target => 
				{
					document.getElementById(target).disabled=!document.getElementById(target).disabled;
					if(document.getElementById(target).classList.contains('disabled'))
					{
						document.getElementById(target).classList.remove('disabled');
					}
					else
					{
						document.getElementById(target).classList.add('disabled');
					}
				})

				if (!item.classList.contains('active'))
					{
						item.classList.add('active');
					}
					else
					{
						item.classList.remove('active');
					}
			})

			item.addEventListener('mouseover', event =>
			{
				if (mouseIsDown)
				{

					item.target=item.getAttribute('target').split(" ");
					item.target.forEach(target => 
					{
						document.getElementById(target).disabled=!document.getElementById(target).disabled;
						if(document.getElementById(target).classList.contains('disabled'))
						{
							document.getElementById(target).classList.remove('disabled');
						}
						else
						{
							document.getElementById(target).classList.add('disabled');
						}
					})
					if (!item.classList.contains('active'))
					{
						item.classList.add('active');
					}
					else
					{
						item.classList.remove('active');
					}
				}
			})
		})
	}

	submitButtonsEventHandler = function() 
	{
		document.querySelectorAll('.submit').forEach(item =>
		{
			item.addEventListener('mousedown', event=>
			{
				item.classList.add('active');
			})
			document.addEventListener('mouseup', event=>
			{
				item.classList.remove('active');
			})
		})	
	}

	flyoutMenuClickedHandler = function(event)
	{
		var csInterface = new CSInterface();
		switch (event.data.menuId)
		{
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
				csInterface.evalScript('maxNumberOfRays=108');
				syncVars();
				csInterface.evalScript('update();');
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
				csInterface.evalScript('maxNumberOfRays=72');
				syncVars();
				csInterface.evalScript('update();');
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
				csInterface.evalScript('maxNumberOfRays=48');
				syncVars();
				csInterface.evalScript('update();');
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
				csInterface.evalScript('maxNumberOfRays=32');
				syncVars();
				csInterface.evalScript('update();');
				break;
		}
	}

	returnAllowedChars = function(item) 
	{
		if (item.unit == ' px')
		{
			return /[0-9/+/\-/%/p/x/ ]+/;
		}
		else if (item.unit == '°')
		{
			return /[0-9/+/\-/°/r/a/d/ /\.]+/;
		}
		else if (item.unit == ' mm')
		{
			return /[0-9/+/\-/m/ ]+/;
		}
	}

	interpretValue = function(item) 
	{
		//if item.value is only numbers
		if (/^[0-9]+$/.test(item.value))
		{
			item.value=parseInt(item.value) + item.unit;
		}
		else if (item.id == 'fx')
		{
			if (/^[-\+]*[0-9]+[ ]?%$/.test(item.value))
			{
				item.value= Math.round(parseInt(item.value)/100 * canvas.w) + item.unit;
			}
			if (/^[-\+]*[0-9]+[ ]?px?$/.test(item.value))
			{
				item.value=parseInt(item.value) + item.unit;
			}
			else 
			{
				item.value= 0 +item.unit
			}
		}
		else if (item.id == 'fy')
		{
			if (/^[-\+]*[0-9]+[ ]?%$/.test(item.value))
			{
				item.value= Math.round(parseInt(item.value)/100 * canvas.h) + item.unit;
			}
			if (/^[-\+]*[0-9]+[ ]?px?$/.test(item.value))
			{
				item.value=parseInt(item.value) + item.unit;
			}
			else 
			{
				item.value=0 + item.unit;
			}
		}
		else if (item.id == 'fov')
		{
			if (/^[-\+]*[0-9]+\.?[0-9]*[ ]?rad$/.test(item.value))
			{
				item.value=deg(parseFloat(item.value)) + item.unit;
				document.querySelector('#fov').dispatchEvent(new Event('change'));
			}
			else if (/^[-\+]*[0-9]*[ ]?°?$/.test(item.value))
			{
				item.value=parseInt(item.value) + item.unit;
			}
			else 
			{
				item.value=90 + item.unit;
				item.dispatchEvent(new Event('change'));
			}
		}
		else if (item.id == 'fLength')
		{
			if (/^[-\+]*[0-9]*,?[0-9]*[ ]?mm?$/.test(item.value))
			{
				item.value=parseInt(item.value) + item.unit;

			}
			else
			{
				document.querySelector('#fov').value=90 + document.querySelector('#fov').unit;
				document.querySelector('#fov').dispatchEvent(new Event('change'));
			}
		}
		else if (item.id == 'rx' || item.id == 'ry' || item.id == 'rz')
		{
			if (/^[-\+]*[0-9]*\.?[0-9]*[ ]?°?$/.test(item.value))
			{
				item.value=parseInt(item.value) + item.unit;
			}
			else if (/^[-\+]*[0-9]+\.?[0-9]*[ ]?rad$/.test(item.value))
			{
				var itemNewValue = deg(parseFloat(item.value));
				if (itemNewValue>item.max)
				{
					item.value=item.max + item.unit;
				}
				else if (itemNewValue <item.min)
				{
					item.value=item.min + item.unit;
				}
				else
				{
					item.value=itemNewValue + item.unit;
				}	
			}
			else 
			{
				item.value=0 + item.unit;
			}
		}

		item.value=parseInt(item.value) + item.unit;
	}

	vpMatchToButton = function()
	{
		document.querySelectorAll('.vpMatch').forEach(item =>
		{
		    item.addEventListener('mouseover', event=>
		    {
		    	item.classList.add('hover');
		    })
		    
		    item.addEventListener('mouseout', event=>
		    {
		    	item.classList.remove('hover');
		    })

		    item.addEventListener('click', e =>
			{
				perspMatchBtnClicked=true;
				if (!item.classList.contains('active'))
				{
					var vpMatchArray = document.querySelectorAll('.vpMatch');
					//if doesn't contain active and none else contains active : store tool.
					if (   !vpMatchArray[0].classList.contains('active') 
					 	&& !vpMatchArray[1].classList.contains('active')
						&& !vpMatchArray[2].classList.contains('active'))
					{
						csInterface.evalScript('storedTool = getTool();')
						debug('current tool stored');
						csInterface.evalScript('setTool("penTool")');
						debug("current tool set to 'penTool'");
						document.querySelector('#visibility').classList.add('active');
					}

					document.querySelectorAll('.vpMatch').forEach(item =>
					{
						item.classList.remove('active');
					})
					item.classList.add('active');
				}
				else if (item.classList.contains('active'))
				{
					item.classList.remove('active');
					csInterface.evalScript('setTool(storedTool);')
					debug('user tool restored');
				}

				vpMatch();
			})
		})

		document.querySelectorAll('.clear').forEach(item =>
		{
		    item.addEventListener('mouseover', event=>
		    {
		    	item.classList.add('hover');
		    })
		    item.addEventListener('mouseout', event=>
		    {
		    	item.classList.remove('hover');
		    })

		    item.addEventListener('click', event =>
		    {
		    	clearVPMatch(item);
		    })
		})
	}
		
	initMatchButtons = function()
	{
		document.querySelector('#firstSlot').innerHTML = LVPBtnString;
		document.querySelector('#secondSlot').innerHTML = TVPBtnString;
		document.querySelector('#thirdSlot').innerHTML = RVPBtnString;

		document.querySelector('#firstSlotClear').innerHTML = LVPClearString;
		document.querySelector('#secondSlotClear').innerHTML = TVPClearString;
		document.querySelector('#thirdSlotClear').innerHTML = RVPClearString;	
	}

	rotateMatchVPsEventHandler = function()
	{
		document.querySelector('#rotateMatchVPs').addEventListener('click', e => 
		{
			if (document.querySelector('#rotateMatchVPs').classList.contains('a'))
			{
				document.querySelector('#firstSlot').innerHTML = LVPBtnString;
				document.querySelector('#secondSlot').innerHTML = TVPBtnString;
				document.querySelector('#thirdSlot').innerHTML = RVPBtnString;

				document.querySelector('#firstSlotClear').innerHTML = LVPClearString;
				document.querySelector('#secondSlotClear').innerHTML = TVPClearString;
				document.querySelector('#thirdSlotClear').innerHTML = RVPClearString;

				vpMatchCycle = 'top';
			}
			else if (document.querySelector('#rotateMatchVPs').classList.contains('b'))
			{
				document.querySelector('#firstSlot').innerHTML = TVPBtnString;
				document.querySelector('#secondSlot').innerHTML = RVPBtnString;
				document.querySelector('#thirdSlot').innerHTML = BVPBtnString;

				document.querySelector('#firstSlotClear').innerHTML = TVPClearString;
				document.querySelector('#secondSlotClear').innerHTML = RVPClearString;
				document.querySelector('#thirdSlotClear').innerHTML = BVPClearString;

				vpMatchCycle = 'right';
			}
			else if (document.querySelector('#rotateMatchVPs').classList.contains('c'))
			{
				document.querySelector('#firstSlot').innerHTML = RVPBtnString;
				document.querySelector('#secondSlot').innerHTML = BVPBtnString;
				document.querySelector('#thirdSlot').innerHTML = LVPBtnString;

				document.querySelector('#firstSlotClear').innerHTML = RVPClearString;
				document.querySelector('#secondSlotClear').innerHTML = BVPClearString;
				document.querySelector('#thirdSlotClear').innerHTML = LVPClearString;

				vpMatchCycle = 'bottom';
			}
			else if (document.querySelector('#rotateMatchVPs').classList.contains('d'))
			{
				document.querySelector('#firstSlot').innerHTML = BVPBtnString;
				document.querySelector('#secondSlot').innerHTML = LVPBtnString;
				document.querySelector('#thirdSlot').innerHTML = TVPBtnString;

				document.querySelector('#firstSlotClear').innerHTML = BVPClearString;
				document.querySelector('#secondSlotClear').innerHTML = LVPClearString;
				document.querySelector('#thirdSlotClear').innerHTML = TVPClearString;

				vpMatchCycle = 'left';
			}

			vpMatchToButton();
		})	
	}

	settingBtnEventHandler = function()
	{
		document.querySelector('#settingsBtn').addEventListener('click', e =>
		{
			csInterface.evalScript('setTool(storedTool)');
			if (storedVisibilityState==false)
			{
				document.querySelector('#visibility').classList.remove('active');
			}
			else if (storedVisibilityState==true)
			{

				document.querySelector('#visibility').classList.add('active');
			}
			//if a Perspective Match Btn was clicked (grid visibility has been previously disabled) and if grid is supposed to be visible
			if (!document.querySelector('#visibility').classList.contains('active') && perspMatchBtnClicked==true)
			{
				csInterface.evalScript('deselectVPMatch()');
				csInterface.evalScript('revealGrid()');
				perspMatchBtnClicked=false;
			} 
			else if (document.querySelector('#visibility').classList.contains('active') && perspMatchBtnClicked==true)
			{
				csInterface.evalScript('deselectVPMatch()');
				perspMatchBtnClicked=false;
			}
		})
	}

	perspMatchBtnEventHandler = function()
	{
		document.querySelector('#perspMatchBtn').addEventListener('click', e=>
		{
			storedVisibilityState = document.querySelector('#visibility').classList.contains('active');

			if (document.querySelector('#LVP').classList.contains('active'))
			{
				csInterface.evalScript('lVPMatch()');
				perspMatchBtnClicked=true;
			}
			else if (document.querySelector('#TVP').classList.contains('active'))
			{
				csInterface.evalScript('tVPMatch()');
				perspMatchBtnClicked=true;
			}
			else if (document.querySelector('#RVP').classList.contains('active'))
			{
				csInterface.evalScript('rVPMatch()');
				perspMatchBtnClicked=true;
			}
			else if (document.querySelector('#BVP').classList.contains('active'))
			{
				csInterface.evalScript('bVPMatch()');
				perspMatchBtnClicked=true;
			}
			else
			{

			}
		})
	}

/* ----------------------------------------------------------------
NAMESPACE
------------------------------------------------------------------*/
var GridzUI = {};

GridzUI.init = function()
{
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
	rotateMatchVPsEventHandler();
	settingBtnEventHandler();
	perspMatchBtnEventHandler();
}