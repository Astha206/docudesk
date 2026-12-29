require("dotenv").config();
// Loads the dotenv package,then config() reads .env and loads into process.env 
// process represents currently running node program 

const cors = require("cors")

const express = require("express");
const mongoose = require("mongoose");
const documentRoutes = require("./routes/documentRoutes");
const { rateLimit } = require("./middleware/safetyMiddleware");


const app = express();
// Creates the Express application object 

const PORT = 3000;
const MONGO_URI = process.env.MONGODB_URI


// Enables Cross-Origin Resource Sharing so the browser frontend (e.g., Vite) can call this API.
app.use(cors());
// app.use - adds a function/router to the list of handlers Express runs for incoming requests.
app.use(express.json());
// express.json - converts json text to js object and attaches to req.body


app.use("/auth", require("./routes/authRoutes"));
app.use("/api", rateLimit(), require("./routes/askRoute"));
app.use("/api", rateLimit(), require("./routes/statsRoute"));
app.use(documentRoutes);




//confirms the Express server is responding
app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok" });
})


//test route - sends back the json data client sent to server 
app.post("/echo", (req, res) => {
    res.status(200).json({ received: req.body })
})



// 404 catch-all: runs only if no earlier route matched the request.
app.use((req, res) => {
    res.status(404).json({ error: "route not found" })

}
)



// Centralized error handler - for unexpected errors 
app.use((err,req,res,next) =>{
    console.error(err) // writes to stderr
    const isClientUploadErr = err.name === "MulterError" || err.message === "Only JPG and PNG files are allowed";
    const status = err.statusCode || (isClientUploadErr ? 400 : 500)
    res.status(status).json({error :err.message || "Internal server error"})
})

// // Validates MONGO_URI, connects to MongoDB before opening the port, and exits with 1 on failure.
async function startServer(){

    if(!MONGO_URI){
        console.error("Missing MONGO_URI in .env");
        process.exit(1); // tops the Node.js process immediately with exit code 1(exited with error)
    }

    try{
        await mongoose.connect(MONGO_URI);
    console.log("Connected to MongoDB Atlas");

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });

    }
    catch(err){
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
    }

}

startServer()





