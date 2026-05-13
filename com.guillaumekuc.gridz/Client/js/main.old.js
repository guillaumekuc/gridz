// CSInterface.js
	/**************************************************************************************************
	*
	* ADOBE SYSTEMS INCORPORATED
	* Copyright 2013 Adobe Systems Incorporated
	* All Rights Reserved.
	*
	* NOTICE:  Adobe permits you to use, modify, and distribute this file in accordance with the
	* terms of the Adobe license agreement accompanying it.  If you have received this file from a
	* source other than Adobe, then your use, modification, or distribution of it requires the prior
	* written permission of Adobe.
	*
	**************************************************************************************************/

	/**
	 * Stores constants for the window types supported by the CSXS infrastructure.
	 */

	function CSXSWindowType()
	{
	};

	/** Constant for the CSXS window type Panel. **/
	CSXSWindowType._PANEL = "Panel";

	/** Constant for the CSXS window type Modeless. **/
	CSXSWindowType._MODELESS = "Modeless";

	/** Constant for the CSXS window type ModalDialog. **/
	CSXSWindowType._MODAL_DIALOG = "ModalDialog";

	/** EvalScript error message**/
	EvalScript_ErrMessage = "EvalScript error.";

	/**
	 * Class Version
	 * Defines a version number with major, minor, micro, and special 
	 * components. The major, minor and micro values are numeric; the special 
	 * value can be any string. 
	 *
	 * @param major   The major version component, a positive integer up to nine digits long.
	 * @param minor   The minor version component, a positive integer up to nine digits long.
	 * @param micro   The micro version component, a positive integer up to nine digits long.
	 * @param special The special version component, an arbitrary string.
	 *
	 * @return A Version object.
	 */
	function Version(major, minor, micro, special)
	{
		this.major = major;
		this.minor = minor;
		this.micro = micro;
		this.special = special;		
	};

	/**
	 * The maximum value allowed for a Numeric version component.
	 * This reflects the maximum value allowed in PlugPlug and the manifest schema.
	 */
	Version.MAX_NUM = 999999999;
			 
	/**
	 * Class VersionBound
	 * Defines a boundary for a version range, which associates a Version object with a flag for whether it is an inclusive 
	 * or exclusive boundary.
	 *
	 * @param version   The Version object. 
	 *					@see Version class.
	 * @param inclusive True if this boundary is inclusive, false if it is exclusive.
	 *
	 * @return A VersionBound object.
	 */	
	function VersionBound(version, inclusive)
	{
		this.version = version;
		this.inclusive = inclusive;
	};
			
	/**
	 * Class VersionRange.
	 * Defines a range of versions using a lower boundary and optional upper boundary.
	 *
	 * @param lowerBound The VersionBound object. @see VersionBound.
	 * @param upperBound The VersionBound object, or null for a range with no upper boundary. @see VersionBound.
	 *
	 * @return A VersionRange object.
	 */
	function VersionRange(lowerBound, upperBound)
	{
		this.lowerBound = lowerBound;
		this.upperBound = upperBound;
	};

	/**
	 * Class Runtime.
	 * Represents a runtime related to the CSXS infrastructure. Extensions can declare dependencies on particular 
	 * CSXS runtime versions in the extension manifest.
	 *
	 * @param name 	  The runtime name. 
	 * @param version The VersionRange object. @see VersionRange.
	 *
	 * @return A Runtime object.
	 */
	function Runtime(name, versionRange)
	{
		this.name = name;
		this.versionRange = versionRange;
	};

	/**
	* Class Extension.
	* Contains the classes that define data types for the CEP libraries.
	*
	* @param id 					 The unique identifier of this extension.
	* @param name 					 The localizable display name of this extension. 
	* @param mainPath 				 The path of the "index.html" file.
	* @param basePath 				 The base path of this extension. 
	* @param windowType 			 The window type of the main window of this extension. Valid values are defined by CSXSWindowType. @see CSXSWindowType.
	* @param width 					 The default width in pixels of the main window of this extension. 
	* @param height 				 The default height in pixels of the main window of this extension.
	* @param minWidth 				 The minimum width in pixels of the main window of this extension.
	* @param minHeight 				 The minimum height in pixels of the main window of this extension.
	* @param maxWidth 				 The maximum width in pixels of the main window of this extension. 
	* @param maxHeight 				 The maximum height in pixels of the main window of this extension.
	* @param defaultExtensionDataXml The extension data contained in the default ExtensionDispatchInfo section of the extension manifest. 
	* @param specialExtensionDataXml The extension data contained in the application-specific ExtensionDispatchInfo section of the extension manifest.
	* @param requiredRuntimeList 	 An array of Runtime objects for runtimes required by this extension. @see VersionRange.
	* @param isAutoVisible 			 True if this extension is visible on loading. 
	* @param isPluginExtension 		 True if this extension has been deployed in the Plugins folder of the host application. 
	*
	* @return An Extension object.
	*/
	function Extension(id, name, mainPath, basePath, windowType, width, height, minWidth, minHeight, maxWidth, maxHeight, 
					   defaultExtensionDataXml, specialExtensionDataXml, requiredRuntimeList, isAutoVisible, isPluginExtension)
	{
		this.id = id;
		this.name = name;
		this.mainPath = mainPath;
		this.basePath = basePath;
		this.windowType = windowType;
		this.width = width;
		this.height = height;
		this.minWidth = minWidth;
		this.minHeight = minHeight;
		this.maxWidth = maxWidth;
		this.maxHeight = maxHeight;
		this.defaultExtensionDataXml = defaultExtensionDataXml;
		this.specialExtensionDataXml = specialExtensionDataXml;
		this.requiredRuntimeList = requiredRuntimeList;
		this.isAutoVisible = isAutoVisible;
		this.isPluginExtension = isPluginExtension;
	};

	/**
	 * Class CSEvent.
	 * You can use it to dispatch a standard Javascript event.
	 *
	 * @param type 		  Event type.
	 * @param scope 	  The scope of event, can be "GLOBAL" or "APPLICATION".
	 * @param appId 	  The unique identifier of the application that generated the event.
	 * @param extensionId The unique identifier of the extension that generated the event.
	 *
	 * @return CSEvent object
	 */
	function CSEvent(type, scope, appId, extensionId)
	{
	    this.type = type;
	    this.scope = scope;
	    this.appId = appId;
	    this.extensionId = extensionId;
	};

	/** The event specific data. **/
	CSEvent.prototype.data = "";

	/**
	 * Class SystemPath 
	 * Stores operating-system-specific location constants for use getSystemPath method.
	 */	
	function SystemPath()
	{	    
	};

	/** Identifies the path to user data.  */	
	SystemPath.USER_DATA = "userData";

	/** Identifies the path to common files for Adobe applications.  */	
	SystemPath.COMMON_FILES = "commonFiles";			

	/** Identifies the path to the user's default document folder.  */
	SystemPath.MY_DOCUMENTS = "myDocuments";

	/** Identifies the path to current extension.  */
	/** DEPRECATED, PLEASE USE EXTENSION INSTEAD.  */	
	SystemPath.APPLICATION = "application";

	/** Identifies the path to current extension.  */	
	SystemPath.EXTENSION = "extension";

	/** Identifies the path to hosting application's executable.  */	
	SystemPath.HOST_APPLICATION = "hostApplication";

	/**
	 * Class ColorType 
	 * Stores the color-type constants.
	 */	
	function ColorType()
	{				
	};

	/** rgb type. */
	ColorType.RGB = "rgb";

	/** gradient type. */
	ColorType.GRADIENT = "gradient";

	/** none type. */
	ColorType.NONE = "none";

	/**
	 * Class RGBColor 
	 * Stores an RGB color with red, green, blue, and alpha values. All values are in the range
	 * [0.0 to 255.0]. Invalid numeric values are converted to numbers within this range.
	 * 
	 * @param red   The red value, in the range [0.0 to 255.0].
	 * @param green The green value, in the range [0.0 to 255.0].
	 * @param blue  The blue value, in the range [0.0 to 255.0].
	 * @param alpha The alpha (transparency) value, in the range [0.0 to 255.0]. 
	 * 		  		The default (255.0) means that the color is fully opaque.
	 *
	 * @return RGBColor object.
	 */	
	function RGBColor(red, green, blue, alpha)
	{
		this.red = red;
		this.green = green;
		this.blue = blue;
		this.alpha = alpha;
	};

	/**
	 * Class Direction
	 * Stores a point information.
	 *
	 * @param x X axis position.
	 * @param y Y axis position.
	 *
	 * @return Direction object.
	 */
	function Direction(x, y)
	{
		this.x = x;
		this.y = y;
	};

	/**
	 * Class GradientStop
	 * Stores gradient stop information.
	 *
	 * @param offset   The offset of the gradient stop, in the range [0.0 to 1.0].
	 * @param rgbColor The RGBColor object. @see RGBColor.
	 *
	 * @return GradientStop object.
	 */	
	function GradientStop(offset, rgbColor)
	{
		this.offset = offset;
		this.rgbColor = rgbColor;
	};

	/**
	 * Class GradientColor
	 * Stores gradient color information.
	 *
	 * @param type 		 	   The gradient type, the only valid value is "linear".  
	 * @param direction 	   A vector describing the direction of the gradient. 
	 *						   A point value, in which the y component is 0 and the x component 
	 *						   is positive or negative for a right or left direction,
	 * 						   or the x component is 0 and the y component is positive or negative for 
	 *						   an up or down direction. @see Direction.
	 * @param numStops  	   The number of stops.
	 * @param gradientStopList An array of GradientStop objects. @see GradientStop.
	 * 
	 * @return GradientColor object.
	 */
	function GradientColor(type, direction, numStops, arrGradientStop)
	{
		this.type = type;
		this.direction = direction;
		this.numStops = numStops;
		this.arrGradientStop = arrGradientStop;
	};	

	/**
	 * Class UIColor
	 * Stores color information, including the type, anti-alias level, and specific color 
	 * values in a color object of an appropriate type.
	 *
	 * @param type 			 The color type constant, 1 for "rgb" and 2 for "gradient".   
	 * @param antialiasLevel The anti-alias level constant.  
	 * @param color 		 A GradientColor object or a RGBColor containing specific color information. 
	 *						 The type of color object depends on type parameter. @see GradientColor and RGBColor.
	 *
	 * @return UIColor object.
	 */		
	function UIColor(type, antialiasLevel, color)
	{
		this.type = type;
		this.antialiasLevel = antialiasLevel;
		this.color = color;
	};
			
	/**
	 * Class AppSkinInfo
	 * Stores window-skin properties, such as color and font. All parameters' type are UIColor. @see UIColor.
	 *
	 * @param baseFontFamily 			The base font family of the application.
	 * @param baseFontSize 				The base font size of the application.
	 * @param appBarBackgroundColor 	The application bar background color.
	 * @param panelBackgroundColor 		The background color of the extension panel.
	 * @param appBarBackgroundColorSRGB The application bar background color, as sRGB.
	 * @param panelBackgroundColorSRGB  The background color of the extension panel, as sRGB.
	 * @param systemHighlightColor      The operating-system highlight color, as sRGB.
	 *
	 * @return AppSkinInfo object.
	 */	
	function AppSkinInfo(baseFontFamily, baseFontSize, appBarBackgroundColor, panelBackgroundColor, appBarBackgroundColorSRGB, panelBackgroundColorSRGB, systemHighlightColor)
	{
		this.baseFontFamily = baseFontFamily;
		this.baseFontSize = baseFontSize;
		this.appBarBackgroundColor = appBarBackgroundColor;
		this.panelBackgroundColor = panelBackgroundColor;
		this.appBarBackgroundColorSRGB = appBarBackgroundColorSRGB;
		this.panelBackgroundColorSRGB = panelBackgroundColorSRGB;
		this.systemHighlightColor = systemHighlightColor;
	};

	/**
	 * Class HostEnvironment
	 * Stores information about the environment in which the extension is loaded. 
	 *
	 * @param appName 	   The application's name.
	 * @param appVersion   The application's version.
	 * @param appLocale    The application's current license locale.
	 * @param appId 	   The application's unique identifier.
	 * @param isAppOffline True if the application is currently offline.
	 * @param appSkinInfo  A skin-information object containing the application's default color and font styles. @see AppSkinInfo.
	 * @param appUILocale  The application's current UI locale.
	 *
	 * @return HostEnvironment object.
	 */		
	function HostEnvironment(appName, appVersion, appLocale, appUILocale, appId, isAppOffline, appSkinInfo)
	{
		this.appName = appName;
		this.appVersion = appVersion;
		this.appLocale = appLocale;
		this.appUILocale = appUILocale;
		this.appId = appId;
		this.isAppOffline = isAppOffline;		
		this.appSkinInfo = appSkinInfo;
	};

	/***********************************************************************************/
	/** 
	 * Class CSInterface.
	 * You can use it to communicate with native application.
	 *
	 * @return CSInterface object
	 */
	function CSInterface()
	{
	};

	/**
	 * User can add this event listener to handle native application theme color changes.
	 * Callback function gives extensions ability to fine-tune their theme color after the
	 * global theme color has been changed.
	 * The callback function should be like below:
	 *
	 * @example 
	 * // event is a CSEvent object, but user can ignore it.
	 * function OnAppThemeColorChanged(event)
	 * {
	 *	  // Should get a latest HostEnvironment object from application.
	 *	  var skinInfo = JSON.parse(window.__adobe_cep__.getHostEnvironment()).appSkinInfo;
	 *    // Gets the style information such as color info from the skinInfo, 
	 *	  // and redraw all UI controls of your extension according to the style info.
	 * }  
	 */
	CSInterface.THEME_COLOR_CHANGED_EVENT = "com.adobe.csxs.events.ThemeColorChanged";

	/** The host environment data object **/
	CSInterface.prototype.getSkinInfo= function()
	{
	        return JSON.parse(window.__adobe_cep__.getHostEnvironment()).appSkinInfo;
	}

	CSInterface.prototype.hostEnvironment = JSON.parse(window.__adobe_cep__.getHostEnvironment());

	/** Close the current extension **/
	CSInterface.prototype.closeExtension = function()
	{
		window.__adobe_cep__.closeExtension();
	};

	/**
	 * Get system path.
	 *
	 * @param pathType A string containing a path-type constant defined in the SystemPath class, 
	 * 		           such as SystemPath.USER_DATA.
	 * @return path string
	 */
	CSInterface.prototype.getSystemPath = function(pathType)
	{
		var path = decodeURI(window.__adobe_cep__.getSystemPath(pathType));
		var OSVersion = this.getOSInformation();
		if (OSVersion.indexOf("Windows") >= 0)
		{
		  path = path.replace("file:///", "");
		}
		else if (OSVersion.indexOf("Mac") >= 0)
		{
		  path = path.replace("file://", "");
		}    
	    return path;
	};

	/**
	 * Eval scripts. You can use it to operate the DOM of native application.
	 *
	 * @param script   The raw JavaScript.
	 * @param callback The callback function that receives the execution result of the script. This parameter is optional.
	 * 				   If it fails to execute the script, the callback function will receive the error message EvalScript_ErrMessage.
	 */
	CSInterface.prototype.evalScript = function(script, callback)
	{
	    if(callback == null || callback == undefined)
	    {
	        callback = function(result){};
	    }
	    window.__adobe_cep__.evalScript(script, callback);
	};

	/**
	 * Get the identifier of the host application.
	 *
	 * @return a string identifier of the host application
	 */
	CSInterface.prototype.getApplicationID = function()
	{
	    var appId = this.hostEnvironment.appId;
	    return appId;
	};

	/**
	 * Get host capability information about the host application.
	 *
	 * @return an object that contains host capability information
	 */
	CSInterface.prototype.getHostCapabilities = function()
	{
	    var hostCapabilities = JSON.parse(window.__adobe_cep__.getHostCapabilities() );
	    return hostCapabilities;
	};

	/**
	 * Triggering a CS Event programmatically. You can use it to dispatch a CSEvent.
	 *
	 * @param event a CS Event
	 */
	CSInterface.prototype.dispatchEvent = function(event)
	{
	    if (typeof event.data == "object")
	    {
	        event.data = JSON.stringify(event.data);
	    }
	    
	    window.__adobe_cep__.dispatchEvent(event);
	};

	/**
	 * Register a CS Event listener. You can use it to listen a CSEvent.
	 *
	 * @param type     The Event type
	 * @param listener The JavaScript function that receives a notification when 
	 *                 a CS event of the specified type occurs.
	 * @param obj 	   The object that listener belongs to. Use it when listener is a method  
	 *				   of an object. This parameter is optional and its default value is null.
	 */
	CSInterface.prototype.addEventListener = function(type, listener, obj)
	{
	    window.__adobe_cep__.addEventListener(type, listener, obj);
	};

	/**
	 * Remove the CS Event listener. 
	 *
	 * @param type event type
	 * @param listener The JavaScript function that receives a notification when 
	 *                 a CS event of the specified type occurs.
	 * @param obj 	   The object that listener belongs to. Use it when listener is a method  
	 *				   of an object. This parameter is optional and its default value is null.
	 */
	CSInterface.prototype.removeEventListener = function(type, listener, obj)
	{
	    window.__adobe_cep__.removeEventListener(type, listener, obj);
	};

	/**
	 * Loads and launches another extension. If the target extension is already loaded, it is activated.
	 *
	 * @param extensionId   The extension's unique identifier.
	 * @param startupParams Startup parameters to be passed to the loaded extension.
	 * 	 					Specify key-value pairs as a GET URL parameter list; for example: "key1=value1&amp;key2=value2".
	 *						Currently this parameter is not supported by CEP, so it will always be "" for now.
	 * 
	 * @example 
	 * To launch the extension "help" with ID "HLP" from this extension, call:
	 * requestOpenExtension("HLP", "");
	 * 
	 */
	CSInterface.prototype.requestOpenExtension = function(extensionId, params)
	{
		window.__adobe_cep__.requestOpenExtension(extensionId, params);
	};

	/**
	 * Retrieves the list of extensions currently loaded in the current host application.
	 * The extension list is initialized once, and remains the same during the lifetime of the CSXS session.
	 * 
	 * @param extensionIds An array of unique identifiers for extensions of interest.
	 * 					   If omitted, retrieves data for all extensions.
	 *
	 * @return An Extension object.
	 */	
	CSInterface.prototype.getExtensions = function(extensionIds)
	{
		var extensionIdsStr = JSON.stringify(extensionIds);		
		var extensionsStr = window.__adobe_cep__.getExtensions(extensionIdsStr);	

		var extensions = JSON.parse(extensionsStr);
		return extensions;
	};

	/**
	 * Retrieves network-related preferences.
	 *
	 * @return A NetworkPreferences object.  
	 */	
	CSInterface.prototype.getNetworkPreferences = function()
	{		        	
		var result = window.__adobe_cep__.getNetworkPreferences();
		var networkPre = JSON.parse(result);

		return networkPre;
	};

	/**
	 * Initializes the resource bundle for this extension with property values for the current application and locale. 
	 * If user wants to support multi-locale to the extension, they should define a property file. An example of the property file content is:
	 * 
	 *  key1=value1
	 *  key2=value2
	 *	key3.value=value3
	 * 
	 * The property file should be placed in its corresponding locale folder. For example for en_US, the property file would be placed in YourExtension/locale/en_US/messages.properties.
	 * Users can define a default property file, placed in "YourExtension/locale/" which will be used when the corresponding locale file is not defined.
	 * Users should initialize locale strings during the loading of the extension. The locale loaded should match the current UI locale of the host application.
	 * 'data-locale' is the custom HTML element attribute and you can added it to each HTML element that you want to localize.
	 *
	 * For example: 
	 * 
	 *	<input type="submit" value="" data-locale="key3"/>
	 *	<script type="text/javascript">
	 *		var cs = new CSInterface();
	 *		// Get properties according to current locale of host application.
	 *		var resourceBundle = cs.initResourceBundle();
	 *		// Refer the locale string.
	 *		document.write(resourceBundle.key1);
	 *		document.write(resourceBundle.key2);
	 *	</script>
	 *
	 * @return An object containing the resource bundle information.
	 */
	CSInterface.prototype.initResourceBundle = function()
	{		        	
		var resourceBundle = JSON.parse(window.__adobe_cep__.initResourceBundle());
		var resElms = document.querySelectorAll('[data-locale]');
		for (var n = 0; n < resElms.length; n++) 
		{
		   var resEl = resElms[n];  
		   // Get the resource key from the element.  
		   var resKey = resEl.getAttribute('data-locale'); 
		   if (resKey) 
		   {  
			   // Get all the resources that start with the key.  
			   for (var key in resourceBundle) 
			   {  
				   if (key.indexOf(resKey) == 0) 
				   {  
					   var resValue = resourceBundle[key];  
					   if (key.indexOf('.') == -1) 
					   {  
						   // No dot notation in resource key,  
						   // assign the resource value to the element's  
						   // innerHTML.  
						   resEl.innerHTML = resValue;  
					   }  
					   else 
					   {  
						   // Dot notation in resource key, assign the  
						   // resource value to the element's property  
						   // whose name corresponds to the substring  
						   // after the dot.  
						   var attrKey = key.substring(key.indexOf('.') + 1);  
						   resEl[attrKey] = resValue;  
					   }  
				   }  
			   }  
		   } 
		} 
		return resourceBundle;
	};

	/**
	 * Writes installation information to a file.
	 *
	 * @return The dump info file path.
	 */
	CSInterface.prototype.dumpInstallationInfo = function()
	{		        	
		return window.__adobe_cep__.dumpInstallationInfo();
	};

	/**
	 * Get current Operating System information including version and 32-bit/64-bit.
	 * Refer to http://www.useragentstring.com/pages/Chrome/ for all of the navigator.userAgent values retrieved by Chrome. 
	 *
	 * @return The OS version in string or "unknown Operation System".
	 */
	CSInterface.prototype.getOSInformation = function()
	{		        	
	    var userAgent = navigator.userAgent;
		
	    if ((navigator.platform == "Win32") || (navigator.platform == "Windows")) 
	    {
	        var winVersion = "Windows platform";
	        if (userAgent.indexOf("Windows NT 5.0") > -1) 
	        {
	            winVersion = "Windows 2000";
	        } 
	        else if (userAgent.indexOf("Windows NT 5.1") > -1) 
	        {
	            winVersion = "Windows XP";
	        } 
	        else if (userAgent.indexOf("Windows NT 5.2") > -1) 
	        {
	            winVersion = "Windows Server 2003";
	        } 
	        else if (userAgent.indexOf("Windows NT 6.0") > -1) 
	        {
	            winVersion = "Windows Vista";
	        } 
	        else if (userAgent.indexOf("Windows NT 6.1") > -1) 
	        {
	            winVersion = "Windows 7";
	        } 
	        else if (userAgent.indexOf("Windows NT 6.2") > -1) 
	        {
	            winVersion = "Windows 8";
	        }
	        
	        var winBit = "32-bit";
	        if (userAgent.indexOf("WOW64") > -1) 
	        {
	            winBit = "64-bit";
	        }
	            
	        return winVersion + " " + winBit;
	    } 
	    else if ((navigator.platform == "MacIntel") || (navigator.platform == "Macintosh")) 
	    {
	        var agentStr = new String();
	        agentStr = userAgent;
			var verLength = agentStr.indexOf(")") - agentStr.indexOf("Mac OS X");
			var verStr = agentStr.substr(agentStr.indexOf("Mac OS X"), verLength);
			var result = verStr.replace("_", ".");
			result = result.replace("_", ".");
	        return result;
	    } 

	    return "Unknown Operation System";
	};
	/**
	 * Opens a page in the default system browser.
	 *
	 * @param url   The URL of the page to open. Must use HTTP or HTTPS protocol.
	 *
	 * @return One of these error codes:\n
	 *      <ul>\n
	 *          <li>NO_ERROR - 0</li>\n
	 *          <li>ERR_UNKNOWN - 1</li>\n
	 *          <li>ERR_INVALID_PARAMS - 2</li>\n
	 *          <li>ERR_INVALID_URL - 201</li>\n
	 *      </ul>\n
	 */
	CSInterface.prototype.openURLInDefaultBrowser = function(url)
	{
	    return cep.util.openURLInDefaultBrowser(url);
	};


	/**
	 * Set panel flyout menu by an XML.
	 *
	 * Since 5.2.0
	 *
	 * If user wants to be noticed when clicking an menu item, user needs to register "com.adobe.csxs.events.flyoutMenuClicked" Event by calling AddEventListener.
	 * When an menu item is clicked, the event callback function will be called. 
	 * The "data" attribute of event is an object which contains "menuId" and "menuName" attributes. 
	 *
	 * @param menu     A XML string which describes menu structure.
	 * An example menu XML:
	 * <Menu>
	 *   <MenuItem Id="menuItemId1" Label="TestExample1" Enabled="true" Checked="false"/>
	 *   <MenuItem Label="TestExample2">
	 *     <MenuItem Label="TestExample2-1" >
	 *       <MenuItem Label="TestExample2-1-1" Enabled="false" Checked="true"/>
	 *     </MenuItem>
	 *     <MenuItem Label="TestExample2-2" Enabled="true" Checked="true"/>
	 *   </MenuItem>
	 *   <MenuItem Label="---" />
	 *   <MenuItem Label="TestExample3" Enabled="false" Checked="false"/>
	 * </Menu>
	 *
	 */
	CSInterface.prototype.setPanelFlyoutMenu = function(menu)
	{
	    if ("string" != typeof menu)
	    {
	        return; 
	    }

	    window.__adobe_cep__.invokeSync("setPanelFlyoutMenu", menu);
	};

	/**
	 * Updates a menu item in the extension window's flyout menu, by setting the enabled
	 * and selection status.
	 *  
	 * Since 5.2.0
	 *
	 * @param menuItemLabel The menu item label. 
	 * @param enabled       True to enable the item, false to disable it (gray it out).
	 * @param checked       True to select the item, false to deselect it.
	 *
	 * @return false when the host application does not support this functionality (HostCapabilities.EXTENDED_PANEL_MENU is false). 
	 *         Fails silently if menu label is invalid.
	 *
	 * @see HostCapabilities.EXTENDED_PANEL_MENU
	 */
	CSInterface.prototype.updatePanelMenuItem = function(menuItemLabel, enabled, checked)
	{
	    var ret = false;
	    if (this.getHostCapabilities().EXTENDED_PANEL_MENU) 
	    {
	        var itemStatus = new MenuItemStatus(menuItemLabel, enabled, checked);
	        ret = window.__adobe_cep__.invokeSync("updatePanelMenuItem", JSON.stringify(itemStatus));
	    }
	    return ret;
	};


	/**
	 * Set context menu by XML string.
	 *
	 * Since 5.2.0
	 *
	 * There are a number of conventions used to communicate what type of menu item to create and how it should be handled.
	 * - an item without menu ID or menu name is disabled and is not shown.
	 * - if the item name is "---" (three hyphens) then it is treated as a separator. The menu ID in this case will always be NULL.
	 * - Checkable attribute takes precedence over Checked attribute.
	 *
	 * @param menu      A XML string which describes menu structure.
	 * @param callback  The callback function which is called when a menu item is clicked. The only parameter is the returned ID of clicked menu item.
	 *
	 * An example menu XML:
	 * <Menu>
	 *   <MenuItem Id="menuItemId1" Label="TestExample1" Enabled="true" Checkable="true" Checked="false"/>
	 *   <MenuItem Id="menuItemId2" Label="TestExample2">
	 *     <MenuItem Id="menuItemId2-1" Label="TestExample2-1" >
	 *       <MenuItem Id="menuItemId2-1-1" Label="TestExample2-1-1" Enabled="false" Checkable="true" Checked="true"/>
	 *     </MenuItem>
	 *     <MenuItem Id="menuItemId2-2" Label="TestExample2-2" Enabled="true" Checkable="true" Checked="true"/>
	 *   </MenuItem>
	 *   <MenuItem Label="---" />
	 *   <MenuItem Id="menuItemId3" Label="TestExample3" Enabled="false" Checkable="true" Checked="false"/>
	 * </Menu>
	 */
	CSInterface.prototype.setContextMenu = function(menu, callback)
	{
	    if ("string" != typeof menu)
	    {
	        return; 
	    }
	    
	    window.__adobe_cep__.invokeAsync("setContextMenu", menu, callback);
	};

	/**
	 * Updates a context menu item by setting the enabled and selection status.
	 *  
	 * Since 5.2.0
	 *
	 * @param menuItemID    The menu item ID. 
	 * @param enabled       True to enable the item, false to disable it (gray it out).
	 * @param checked       True to select the item, false to deselect it.
	 */
	CSInterface.prototype.updateContextMenuItem = function(menuItemID, enabled, checked)
	{
	    var itemStatus = new ContextMenuItemStatus(menuItemID, enabled, checked);
	    ret = window.__adobe_cep__.invokeSync("updateContextMenuItem", JSON.stringify(itemStatus));
	};
// themeManager.js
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
// numInput.js
	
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
// UI.js
	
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
// model.js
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

	var filmFrame={};
		filmFrame.h = 36;
		filmFrame.w = 24;
		filmFrame.k = Math.sqrt(Math.pow(filmFrame.h, 2) + Math.pow(filmFrame.w, 2));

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
			fLength.mm = Math.round(filmFrame.k/(2 * Math.tan(fov.rad/2)))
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
		fov.rad = 2 * Math.atan(filmFrame.k / (2 * fLength.mm));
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

		var sendVarsString = "f.x.px="+f.x.px+"; \
			f.y.px="+f.y.px+"; \
			fov.deg="+fov.deg+";\
			fov.rad="+fov.rad+";\
			fov.axis='"+fov.axis+"';\
			fLength.mm="+fLength.mm+";\
			r.x.deg="+r.x.deg+";\
			r.x.rad="+r.x.rad+";\
			r.y.deg="+r.y.deg+";\
			r.y.rad="+r.y.rad+";\
			r.z.deg="+r.z.deg+";\
			r.z.rad="+r.z.rad+";\
			vpCycle='"+vpCycle+"';\
			vpMatchCycle='"+vpMatchCycle+"';"
		csInterface.evalScript(sendVarsString);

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
	------------------------------------------------------------------*/
	initGridz = function (event)
	{
		debug('method : initGridz')
		setResolution();
		csInterface.addEventListener('gridExists', gridCheckHandler);
		debug('waiting for event gridExists');
		csInterface.evalScript("gridCheck()");
		document.querySelectorAll(".vpMatch").forEach(item =>
		{
			item.classList.remove('active');
			perspMatchBtnClicked=false;
			csInterface.evalScript('setTool(storedTool);')
		})
	}

	gridCheckHandler = function (event)
	{
		var thereIsAGrid= event.data;
		debug('gridExists returned : '+event.data);
		csInterface.removeEventListener('gridExists', gridCheckHandler);
		debug('remove gridExists listener');
		
		fetchOrDefault = function(event) 
		{
			document.removeEventListener('cookiesLoaded', fetchOrDefault);
			if (thereIsAGrid == true)
			{
				whenGrid();
				debug('method : fetchFromPath');
				fetchFromPath();

			} else if (thereIsAGrid==false)
			{
				whenNoGrid();
				debug('method : setDefaultValues');
				csInterface.addEventListener('canvasArray', setDefaultValues);
				debug('waiting for event canvasInfo');
				csInterface.evalScript('getCanvas()');
			}
		}

		debug('waiting for docId');
		debug('waiting for cookiesLoaded');
		document.addEventListener('cookiesLoaded', fetchOrDefault);
		csInterface.addEventListener('docId', loadCookies);
		csInterface.evalScript('setDocId()');
	}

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

		fov.deg = 90;
		fov.rad = rad(fov.deg);
		fov.axis='h';
		document.querySelector('#fovAxis').classList.remove('b','c');
		document.querySelector('#fovAxis').classList.add('a');
		fLength.mm = Math.round(filmFrame.k/(2 * Math.tan(fov.rad/2)));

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
		csInterface.evalScript("construct()");
		debug('Gridz pathItem created');
		csInterface.addEventListener('gridExists', event =>
		{
			if (event.data==true)
			{
				whenGrid();
			}
		})
		csInterface.evalScript("gridCheck()");	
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
		csInterface.evalScript('update()');
		
		debug('Gridz pathItem updated');
		
		if (document.querySelector('#visibility').classList.contains('active'))
		{
			document.querySelector('#visibility').classList.remove('active');
			debug('updated panel state');
		}
		
		// Reset flag after operation completes
		setTimeout(() => { updateInProgress = false; }, 100);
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
// controller.js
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







