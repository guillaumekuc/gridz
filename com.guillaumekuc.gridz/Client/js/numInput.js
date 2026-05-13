	var numInput={};
	numInput.init=function()
	{
		function fireEvent(item) 
		{
			var fireEvent = new CustomEvent('fire');
	    	item.dispatchEvent(fireEvent);
		}

		document.querySelectorAll('.numInput').forEach(item => 
		{
			item.mouseIsDown = false;
			item.mouseIsMoving = false;
			item.DownX = 0;
			item.mouseDownValue = 0;
			item.step=1;
			item.min = item.getAttribute("min") || {};
			item.max = item.getAttribute("max") || {};
			item.range = parseInt(item.max) - parseInt(item.min);
			item.unit = item.getAttribute("unit") || {};

			item.value = item.value + item.unit ; 

			//on Keypress
			item.addEventListener('keypress', event =>
			{
				var allowedChars = returnAllowedChars(item); //function defined in the controller js file
				if(!allowedChars.test(event.key))
				{
					event.preventDefault();
				}
			})

			//on Click
			item.addEventListener('click', e => 
			{
				if (item.mouseIsMoving==false) 
				{			
					item.select();
				}
				item.mouseIsMoving= false;
				item.classList.remove('isMoving');
			})

			//on Focus In (when accessing numInput with Tab key)
			item.addEventListener('focusin', e => 
			{
				item.select();
			})

			item.addEventListener('focusout', e => 
			{
				interpretValue(item);
				fireEvent(item);
			})

			//on press Enter
			item.addEventListener('keydown', e => 
			{
				if (e.keyCode == 13)
				{
		        	item.blur();
		      	}
			})
		
			//on Change
			item.addEventListener('change', e=>
			//corrects value if bouded by min and max values
			{
				if (item.max && parseInt(item.value)>item.max)
				{
					item.value=item.max + item.unit;
				}
				if (item.min && parseInt(item.value)<item.min)
				{
				    item.value=item.min + item.unit;
				}
			})

			//on Mouse Down
			item.addEventListener('mousedown', e => 
			{
				item.mouseIsDown= true;
				item.mouseDownX = e.clientX;
				item.mouseDownValue = parseInt(item.value);
				e.preventDefault();
			})

			//on Mouse Move (drag behaviour)
			document.addEventListener('mousemove', e=> 
			{
				if (item.mouseIsDown === true) 
				{

					item.parentNode.classList.add('hideTooltip');
					//insertNewCSSRule('.tooltip:hover .tooltiptext { visibility : hidden !important; }');
					item.focus();
					item.classList.add('isMoving');
					item.mouseIsMoving=true;
					var translateX = e.clientX-item.mouseDownX;
					var newValue= item.mouseDownValue + (translateX * item.step);
					
					if (item.classList.contains("infinite")==true)
					//jumps to min value each time max value is crossed and vice versa for numInputs with .infinite class.
					{
						if (item.max && newValue > item.max)
						{
							do
							{
							newValue= parseInt(newValue)-item.range;
							}
							while (newValue> item.max)
						}
						if (item.max && newValue < item.min)
						{
							do 
							{
							newValue= parseInt(newValue)+item.range;
							}
							while (newValue < item.min)
						}
					}
					else
					//prevents going above max value and below min value
					{
						if (item.max && newValue > item.max)
						{ 
							newValue=item.max;
						}
						if (item.min && newValue < item.min)
						{
							newValue=item.min;
						}
					}

					item.value = newValue + item.unit;
					item.dispatchEvent(new Event('change'));		
				}
			})

			//on Mouse release	
			document.addEventListener('mouseup', e => 
			{
				if (item.mouseIsDown===true){
					item.parentNode.classList.remove('hideTooltip');
					item.mouseIsDown = false;
					
					// Only blur once, not twice - consolidate the logic
					if (item.mouseIsMoving===true)
					{
						item.mouseIsMoving = false;
						item.dispatchEvent(new Event('change'));
						item.blur(); // Single blur call
					}
					else
					{
						item.blur();
					}
				}

			})

			//right click
			item.addEventListener('contextmenu', e =>
			{
				item.preventDefault();
			}, false)
		})

		// F length and FOV focusin disable each other until focusout.
		document.querySelector('#fov').addEventListener('focusin', event =>
		{
			document.querySelector('#fLength').classList.add('disabled');
		})
		
		document.querySelector('#fov').addEventListener('focusout', event =>
		{
			document.querySelector('#fLength').classList.remove('disabled');
		})

		document.querySelector('#fLength').addEventListener('focusin', event =>
		{
			document.querySelector('#fov').classList.add('disabled');
		})

		document.querySelector('#fLength').addEventListener('focusout', event =>
		{
			document.querySelector('#fov').classList.remove('disabled');
		})
	}

