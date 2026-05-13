    var themeManager=(function themeManager()
    {
        //Child functions
        function toHex(color, delta)
        //Converts the color object to a string in hexadecimal format.
        {
            function computeValue(value, delta)
            {
                var computedValue = !isNaN(delta) ? value + delta : value;

                if (computedValue < 0) 
                {
                    computedValue = 0;
                }
                else if (computedValue > 255)
                {
                    computedValue = 255;
                }
                
                computedValue = Math.floor(computedValue);
        
                computedValue = computedValue.toString(16);

                return computedValue.length === 1 ? "0" + computedValue : computedValue;
            }
        
            var hex = "";
            if (color) 
            {
                hex = computeValue(color.red, delta) + computeValue(color.green, delta) + computeValue(color.blue, delta);
            }
            return hex;
        }

        function addCSSRule(stylesheetId, selector, rule)
        //Edits the CSS to be able to use Host skin colors in client and more. 
        {
            var stylesheet = document.getElementById(stylesheetId);
            
            if (stylesheet)
            {
                stylesheet = stylesheet.sheet;
                
                if (stylesheet.addRule)
                {
                    stylesheet.addRule(selector, rule);
                } 
                else if (stylesheet.insertRule)
                {
                    stylesheet.insertRule(selector + ' { ' + rule + ' }', stylesheet.cssRules.length);
                }
            }
    	}

    	function matchHostTheme(appSkinInfo)
    	//Loads correct styling depending on Host current skin
    	{			
            //Chose colors based on Host skin infos
            var panelBgColor = toHex(appSkinInfo.panelBackgroundColor.color);

            //Edits CSS accordingly
            var styleId="hostStyle";

            addCSSRule(styleId, "*", "background-color:" + "#" + panelBgColor);
            addCSSRule(styleId, "*", "font-size:" + appSkinInfo.baseFontSize + "px;");
            addCSSRule(styleId, "*", "font-family:" + appSkinInfo.baseFontFamily);

            //Darkest/Dark/Light/Lightest stylesheets loading
    		if (appSkinInfo.panelBackgroundColor.color.red<83) 
    		{
    		    document.getElementById("theme").href = "css/darkest.css";
    		} 
            else if (appSkinInfo.panelBackgroundColor.color.red<184)
    		{
    		    document.getElementById("theme").href = "css/dark.css";
    		}
            else if (appSkinInfo.panelBackgroundColor.color.red<240)
            {
                document.getElementById("theme").href = "css/light.css";
            }
            else if (appSkinInfo.panelBackgroundColor.color.red<256)
            {
                document.getElementById("theme").href = "css/lightest.css";
            }
    	}

    	function onHostThemeChange(event)
    	//Fired when Host theme is modified. Calls matchHostTheme.
    	{
    		var appSkinInfo = csInterface.getSkinInfo();
    		matchHostTheme(appSkinInfo);
    	}
    	
    	function init()
    	//Calls matchHostTheme and sets-up the Event Listener to track changes in Host theme colors. 
    	{
    	    var appSkinInfo = csInterface.getSkinInfo();
    	    matchHostTheme(appSkinInfo);
    	    csInterface.addEventListener(CSInterface.THEME_COLOR_CHANGED_EVENT, onHostThemeChange);
    	}

        return {
            init: init
        };
    })();

