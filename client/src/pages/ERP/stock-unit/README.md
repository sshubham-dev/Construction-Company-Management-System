# Bhuvi Manager Stock Unit UI Components

Only the requested React components are included. This is not a standalone frontend.

## Files
- `StockUnitMaster.jsx` — Stock Unit Master page
- `CreateStockUnit.jsx` — create/edit unit modal
- `GlobalUnitConversion.jsx` — Global Unit Conversion page
- `CreateGlobalUnitConversion.jsx` — create/edit conversion modal
- `unitHelpers.js` — API response/error helpers

## Integration
Copy these files into your existing React project, for example:
`src/modules/inventory/stock-units/`

They use Tailwind CSS and `lucide-react`. Pass your existing Axios API instance:
```jsx
import StockUnitMaster from "./modules/inventory/stock-units/StockUnitMaster";
import GlobalUnitConversion from "./modules/inventory/stock-units/GlobalUnitConversion";
import api from "../../services/api"; // adjust to your actual API client

<StockUnitMaster api={api} />
<GlobalUnitConversion api={api} />
```
Add the two page components to your existing routes/navigation. The modals are opened by their respective pages.

## API endpoints expected
- GET/POST `/stock-units`
- PUT/DELETE `/stock-units/:id`
- GET/POST `/stock-unit-conversions`
- PUT/DELETE `/stock-unit-conversions/:id`

Your Axios instance should already contain your backend base URL and authentication interceptors. List endpoints may return an array directly or under `data`, `units`, or `conversions`; adjust `getList()` if your response format differs.
