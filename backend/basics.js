// const gstRate = 0.18;
// let runningTotal = 100;
// runningTotal = runningTotal + 250;
// console.log(runningTotal);
// console.log(gstRate);

// function calculateLineTotal(qty,unitPrice){
//     return qty*unitPrice;
// }

// console.log(calculateLineTotal(5,15));

// const addTax = (amount,taxRate) => amount * (1 + taxRate);

// console.log(addTax(100,0.5));


// const items = [
//     {name:"pen",qty :1,unitPrice :10},
//     {name:"pencil",qty :2,unitPrice :10},
//     {name:"eraser",qty :1,unitPrice :5},
//     {name:"scale",qty :1,unitPrice :20},
// ];

// console.log(items);
// console.log(items[1].name);

// const lineTotals = items.map((item) => item.qty*item.unitPrice);

// console.log(lineTotals);

// const priceyItems = items.filter((item) => item.unitPrice >= 20);
// console.log(priceyItems);

// const subTotal = lineTotals.reduce((acc,num) => acc + num,0)
// console.log(subTotal);

// const billSummary = {
//   vendor: "Metro Supplies",
//   subtotal: 55,
//   currency: "INR"
// };

// const { vendor, subtotal } = billSummary;

// console.log(vendor, subtotal);

// console.log(JSON.stringify(billSummary));

// const jsonString = JSON.stringify(billSummary);

// console.log(JSON.parse(jsonString));


// async function fetchSamplePost(){
//   try{
//     const response = await fetch ("https://jsonplaceholder.typicode.com/posts/1");

//     if (!response.ok){
//       throw new Error(`HTTP error! Status: ${response.status}`)
//     }

//     const data = await response.json();
//     console.log("Fetched title:",data.title);
//   }

//   catch(error){
//     console.error("Failed to fetch post:",error.message);

//   }

// }

// fetchSamplePost()


